const express = require('express');
const db = require('../db');
const { authenticate, authorize, asyncHandler, ApiError, asText, asId } = require('../middleware');
const { PRIORITIES, STATUS_LABELS, canStaffTransition, generateTicketNumber } = require('../constants');
const { notify, logHistory, TICKET_SELECT, getTicketOr404, notifyItStaffAndAdmins } = require('../services');

const router = express.Router();
router.use(authenticate);

function assertAccess(ticket, user) {
  if (!ticket) throw new ApiError(404, 'Ticket bulunamadı.');
  if (user.role === 'employee' && ticket.created_by !== user.id) {
    throw new ApiError(404, 'Ticket bulunamadı.');
  }
}

// ---------------------------------------------------------------------------
// LİSTELEME
// ---------------------------------------------------------------------------
router.get('/', (req, res) => {
  // Sorgu parametresi tek bir metin değilse (örn. ?status[]=a) yok sayılır
  const q = (name) => (typeof req.query[name] === 'string' && req.query[name] !== '' ? req.query[name] : null);
  const status = q('status');
  const priority = q('priority');
  const category_id = q('category_id');
  const department_id = q('department_id');
  const assigned_to = q('assigned_to');
  const search = q('search');
  const scope = q('scope');
  const page = q('page') || 1;
  const pageSize = q('pageSize') || 20;
  const where = [];
  const params = [];

  if (req.user.role === 'employee') {
    where.push('t.created_by = ?');
    params.push(req.user.id);
  } else if (scope === 'mine') {
    where.push('t.assigned_to = ?');
    params.push(req.user.id);
  } else if (scope === 'unassigned') {
    where.push('t.assigned_to IS NULL');
  }

  if (status) { where.push('t.status = ?'); params.push(status); }
  if (priority) { where.push('t.priority = ?'); params.push(priority); }
  if (category_id) { where.push('t.category_id = ?'); params.push(category_id); }
  if (department_id) { where.push('t.department_id = ?'); params.push(department_id); }
  if (assigned_to && req.user.role !== 'employee') { where.push('t.assigned_to = ?'); params.push(assigned_to); }
  if (search) {
    where.push('(t.ticket_number LIKE ? OR t.title LIKE ? OR t.description LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) AS c FROM tickets t ${whereSql}`).get(...params).c;

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const size = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 20));
  const offset = (pageNum - 1) * size;

  const rows = db.prepare(`
    ${TICKET_SELECT} ${whereSql} ORDER BY t.created_at DESC LIMIT ? OFFSET ?
  `).all(...params, size, offset);

  res.json({ tickets: rows, total, page: pageNum, pageSize: size });
});

// ---------------------------------------------------------------------------
// OLUŞTURMA
// ---------------------------------------------------------------------------
router.post('/', asyncHandler(async (req, res) => {
  const title = asText(req.body.title);
  const description = asText(req.body.description);
  const { priority } = req.body;
  if (!title) throw new ApiError(400, 'Başlık zorunludur.');
  if (!description) throw new ApiError(400, 'Açıklama zorunludur.');
  if (req.body.category_id === undefined || req.body.category_id === null || req.body.category_id === '') {
    throw new ApiError(400, 'Kategori seçimi zorunludur.');
  }

  const categoryId = asId(req.body.category_id);
  const category = categoryId && db.prepare('SELECT * FROM categories WHERE id = ? AND is_active = 1').get(categoryId);
  if (!category) throw new ApiError(400, 'Geçersiz kategori.');

  const finalPriority = PRIORITIES.includes(priority) ? priority : 'medium';
  const ticketNumber = generateTicketNumber(db);

  const result = db.prepare(`
    INSERT INTO tickets (ticket_number, title, description, category_id, priority, status, created_by, department_id)
    VALUES (?, ?, ?, ?, ?, 'new', ?, ?)
  `).run(ticketNumber, title, description, category.id, finalPriority, req.user.id, req.user.department_id);

  const ticket = getTicketOr404(result.lastInsertRowid);
  logHistory(ticket.id, req.user.id, 'created', null, ticket.ticket_number);
  notifyItStaffAndAdmins(`Yeni ticket oluşturuldu: ${ticket.ticket_number} — ${ticket.title}`, ticket.id);

  res.status(201).json({ ticket });
}));

// ---------------------------------------------------------------------------
// DETAY
// ---------------------------------------------------------------------------
router.get('/:id', (req, res) => {
  const ticket = getTicketOr404(req.params.id);
  assertAccess(ticket, req.user);
  res.json({ ticket });
});

// ---------------------------------------------------------------------------
// TEMEL ALANLARI DÜZENLEME (başlık/açıklama/kategori) — sadece "Yeni" durumda sahibi, ya da her zaman Admin
// ---------------------------------------------------------------------------
router.put('/:id', asyncHandler(async (req, res) => {
  const ticket = getTicketOr404(req.params.id);
  assertAccess(ticket, req.user);

  const isOwnerEditingNew = req.user.role === 'employee' && ticket.created_by === req.user.id && ticket.status === 'new';
  const isAdmin = req.user.role === 'admin';
  if (!isOwnerEditingNew && !isAdmin) {
    throw new ApiError(403, 'Bu ticket artık işleme alındığı için düzenlenemez.');
  }

  // Gönderilmeyen (veya boş) alanlar mevcut değerini korur
  const newTitle = asText(req.body.title) || ticket.title;
  const newDescription = asText(req.body.description) || ticket.description;

  let newCategory = null;
  const hasCategory = req.body.category_id !== undefined && req.body.category_id !== null && req.body.category_id !== '';
  if (hasCategory) {
    const categoryId = asId(req.body.category_id);
    newCategory = categoryId && db.prepare('SELECT * FROM categories WHERE id = ?').get(categoryId);
    if (!newCategory) throw new ApiError(400, 'Geçersiz kategori.');
    // Pasif bir kategoriye geçiş yapılamaz (ticket zaten o kategorideyse sorun yok)
    if (newCategory.id !== ticket.category_id && !newCategory.is_active) throw new ApiError(400, 'Geçersiz kategori.');
  }
  const newCategoryId = newCategory ? newCategory.id : ticket.category_id;

  const titleChanged = newTitle !== ticket.title;
  const descriptionChanged = newDescription !== ticket.description;
  const categoryChanged = newCategoryId !== ticket.category_id;

  if (titleChanged || descriptionChanged || categoryChanged) {
    db.prepare(`
      UPDATE tickets SET title = ?, description = ?, category_id = ?, updated_at = datetime('now') WHERE id = ?
    `).run(newTitle, newDescription, newCategoryId, ticket.id);

    if (titleChanged) logHistory(ticket.id, req.user.id, 'title', ticket.title, newTitle);
    if (descriptionChanged) logHistory(ticket.id, req.user.id, 'description', null, null);
    if (categoryChanged) logHistory(ticket.id, req.user.id, 'category', ticket.category_name, newCategory.name);
  }

  res.json({ ticket: getTicketOr404(ticket.id) });
}));

// ---------------------------------------------------------------------------
// SAHİPLENME (IT personeli, sadece "Yeni" durumdaki ticketı üzerine alır)
// ---------------------------------------------------------------------------
router.put('/:id/take', authorize('it_staff', 'admin'), asyncHandler(async (req, res) => {
  const ticket = getTicketOr404(req.params.id);
  if (!ticket) throw new ApiError(404, 'Ticket bulunamadı.');
  if (ticket.status !== 'new') throw new ApiError(409, 'Sadece "Yeni" durumundaki ticketlar üzerinize alınabilir.');

  db.prepare(`
    UPDATE tickets SET assigned_to = ?, status = 'assigned', updated_at = datetime('now') WHERE id = ?
  `).run(req.user.id, ticket.id);

  logHistory(ticket.id, req.user.id, 'assigned_to', ticket.assigned_to_name, req.user.full_name);
  logHistory(ticket.id, req.user.id, 'status', STATUS_LABELS[ticket.status], STATUS_LABELS.assigned);
  notify(ticket.created_by, `${ticket.ticket_number} numaralı ticket'ınız ${req.user.full_name} tarafından üstlenildi.`, ticket.id);

  res.json({ ticket: getTicketOr404(ticket.id) });
}));

// ---------------------------------------------------------------------------
// BAŞKA IT PERSONELİNE ATAMA (IT Staff veya Admin)
// ---------------------------------------------------------------------------
router.put('/:id/assign', authorize('it_staff', 'admin'), asyncHandler(async (req, res) => {
  const ticket = getTicketOr404(req.params.id);
  if (!ticket) throw new ApiError(404, 'Ticket bulunamadı.');

  const assignedTo = asId(req.body.assigned_to);
  const staffMember = assignedTo && db.prepare("SELECT * FROM users WHERE id = ? AND role = 'it_staff' AND is_active = 1").get(assignedTo);
  if (!staffMember) throw new ApiError(400, 'Geçerli bir IT personeli seçmelisiniz.');

  const newStatus = ticket.status === 'new' ? 'assigned' : ticket.status;

  // Ticket zaten bu kişideyse (ve durum da değişmeyecekse) geçmişe/bildirime tekrar yazılmaz
  if (ticket.assigned_to === staffMember.id && ticket.status === newStatus) {
    return res.json({ ticket: getTicketOr404(ticket.id) });
  }

  db.prepare(`
    UPDATE tickets SET assigned_to = ?, status = ?, updated_at = datetime('now') WHERE id = ?
  `).run(staffMember.id, newStatus, ticket.id);

  logHistory(ticket.id, req.user.id, 'assigned_to', ticket.assigned_to_name || 'Atanmamış', staffMember.full_name);
  notify(staffMember.id, `${ticket.ticket_number} numaralı ticket size atandı.`, ticket.id);
  if (ticket.status !== newStatus) {
    logHistory(ticket.id, req.user.id, 'status', STATUS_LABELS[ticket.status], STATUS_LABELS[newStatus]);
  }

  res.json({ ticket: getTicketOr404(ticket.id) });
}));

// ---------------------------------------------------------------------------
// DURUM DEĞİŞTİRME (IT Staff / Admin)
// ---------------------------------------------------------------------------
router.put('/:id/status', authorize('it_staff', 'admin'), asyncHandler(async (req, res) => {
  const ticket = getTicketOr404(req.params.id);
  if (!ticket) throw new ApiError(404, 'Ticket bulunamadı.');

  const newStatus = typeof req.body.status === 'string' ? req.body.status : '';
  if (!canStaffTransition(ticket.status, newStatus)) {
    throw new ApiError(409, `"${STATUS_LABELS[ticket.status]}" durumundan "${STATUS_LABELS[newStatus] || newStatus}" durumuna geçilemez.`);
  }

  const assignSelf = !ticket.assigned_to;
  const fields = ["status = ?", "updated_at = datetime('now')"];
  const params = [newStatus];

  if (assignSelf) { fields.push('assigned_to = ?'); params.push(req.user.id); }

  // Çözülme / kapanma tarihleri:
  //  - Çözüldü   → çözülme tarihi yazılır
  //  - Kapatıldı → kapanma tarihi yazılır, çözülme tarihi korunur
  //  - Diğer durumlar (yeniden açma / çalışmaya devam) → ikisi de temizlenir
  if (newStatus === 'resolved') {
    fields.push("resolved_at = datetime('now')", 'closed_at = NULL');
  } else if (newStatus === 'closed') {
    fields.push("closed_at = datetime('now')");
  } else {
    fields.push('resolved_at = NULL', 'closed_at = NULL');
  }

  params.push(ticket.id);
  db.prepare(`UPDATE tickets SET ${fields.join(', ')} WHERE id = ?`).run(...params);

  logHistory(ticket.id, req.user.id, 'status', STATUS_LABELS[ticket.status], STATUS_LABELS[newStatus]);
  if (assignSelf) logHistory(ticket.id, req.user.id, 'assigned_to', 'Atanmamış', req.user.full_name);

  const noteMap = {
    waiting_user: `${ticket.ticket_number} numaralı ticket için sizden yanıt bekleniyor.`,
    resolved: `${ticket.ticket_number} numaralı ticket çözüldü olarak işaretlendi. Lütfen onaylayın.`,
    in_progress: `${ticket.ticket_number} numaralı ticket üzerinde çalışılıyor.`,
    closed: `${ticket.ticket_number} numaralı ticket kapatıldı.`,
  };
  if (noteMap[newStatus]) notify(ticket.created_by, noteMap[newStatus], ticket.id);

  res.json({ ticket: getTicketOr404(ticket.id) });
}));

// ---------------------------------------------------------------------------
// ÖNCELİK DEĞİŞTİRME (IT Staff / Admin)
// ---------------------------------------------------------------------------
router.put('/:id/priority', authorize('it_staff', 'admin'), asyncHandler(async (req, res) => {
  const ticket = getTicketOr404(req.params.id);
  if (!ticket) throw new ApiError(404, 'Ticket bulunamadı.');

  const { priority } = req.body;
  if (!PRIORITIES.includes(priority)) throw new ApiError(400, 'Geçersiz öncelik.');

  // Değer değişmediyse geçmişe "Yüksek → Yüksek" gibi anlamsız bir satır yazılmaz
  if (priority !== ticket.priority) {
    db.prepare("UPDATE tickets SET priority = ?, updated_at = datetime('now') WHERE id = ?").run(priority, ticket.id);
    logHistory(ticket.id, req.user.id, 'priority', ticket.priority, priority);
  }

  res.json({ ticket: getTicketOr404(ticket.id) });
}));

// ---------------------------------------------------------------------------
// ÇALIŞANIN ÇÖZÜM YANITI: "Sorunum çözüldü" / "Sorun devam ediyor"
// ---------------------------------------------------------------------------
router.put('/:id/resolution-response', authorize('employee'), asyncHandler(async (req, res) => {
  const ticket = getTicketOr404(req.params.id);
  assertAccess(ticket, req.user);
  if (ticket.status !== 'resolved') throw new ApiError(409, 'Bu işlem sadece "Çözüldü" durumundaki ticketlar için geçerlidir.');

  const { action } = req.body; // 'confirm' | 'reopen'
  if (!['confirm', 'reopen'].includes(action)) throw new ApiError(400, 'Geçersiz işlem.');

  if (action === 'confirm') {
    db.prepare("UPDATE tickets SET status = 'closed', closed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(ticket.id);
    logHistory(ticket.id, req.user.id, 'status', STATUS_LABELS.resolved, STATUS_LABELS.closed);
    if (ticket.assigned_to) notify(ticket.assigned_to, `${ticket.ticket_number} numaralı ticket, çalışan tarafından "çözüldü" onaylanarak kapatıldı.`, ticket.id);
  } else {
    db.prepare("UPDATE tickets SET status = 'in_progress', resolved_at = NULL, updated_at = datetime('now') WHERE id = ?").run(ticket.id);
    logHistory(ticket.id, req.user.id, 'status', STATUS_LABELS.resolved, STATUS_LABELS.in_progress);
    if (ticket.assigned_to) notify(ticket.assigned_to, `${ticket.ticket_number} numaralı ticket, sorun devam ettiği için yeniden açıldı.`, ticket.id);
  }

  res.json({ ticket: getTicketOr404(ticket.id) });
}));

// ---------------------------------------------------------------------------
// TİCKET GEÇMİŞİ (IT Staff / Admin)
// ---------------------------------------------------------------------------
router.get('/:id/history', authorize('it_staff', 'admin'), (req, res) => {
  const ticket = getTicketOr404(req.params.id);
  if (!ticket) throw new ApiError(404, 'Ticket bulunamadı.');

  const rows = db.prepare(`
    SELECT h.*, u.full_name AS changed_by_name
    FROM ticket_history h LEFT JOIN users u ON u.id = h.changed_by
    WHERE h.ticket_id = ? ORDER BY h.created_at ASC, h.id ASC
  `).all(ticket.id);
  res.json({ history: rows });
});

module.exports = router;
