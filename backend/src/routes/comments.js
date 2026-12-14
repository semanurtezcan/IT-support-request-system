const express = require('express');
const db = require('../db');
const { authenticate, asyncHandler, ApiError } = require('../middleware');
const { notify, getTicketOr404 } = require('../services');

const router = express.Router({ mergeParams: true });
router.use(authenticate);

function assertAccess(ticket, user) {
  if (!ticket) throw new ApiError(404, 'Ticket bulunamadı.');
  if (user.role === 'employee' && ticket.created_by !== user.id) {
    throw new ApiError(404, 'Ticket bulunamadı.');
  }
}

router.get('/', (req, res) => {
  const ticket = getTicketOr404(req.params.ticketId);
  assertAccess(ticket, req.user);

  const includeInternal = req.user.role !== 'employee';
  const rows = db.prepare(`
    SELECT c.*, u.full_name AS author_name, u.role AS author_role
    FROM comments c JOIN users u ON u.id = c.user_id
    WHERE c.ticket_id = ? ${includeInternal ? '' : 'AND c.is_internal = 0'}
    ORDER BY c.created_at ASC
  `).all(ticket.id);

  const attachments = db.prepare('SELECT * FROM attachments WHERE ticket_id = ? AND comment_id IS NOT NULL').all(ticket.id);
  const withFiles = rows.map((c) => ({ ...c, attachments: attachments.filter((a) => a.comment_id === c.id) }));

  res.json({ comments: withFiles });
});

router.post('/', asyncHandler(async (req, res) => {
  const ticket = getTicketOr404(req.params.ticketId);
  assertAccess(ticket, req.user);

  const { message, is_internal } = req.body;
  if (!message || !message.trim()) throw new ApiError(400, 'Yorum boş olamaz.');

  const internalFlag = req.user.role !== 'employee' && is_internal ? 1 : 0;

  const result = db.prepare(`
    INSERT INTO comments (ticket_id, user_id, message, is_internal) VALUES (?, ?, ?, ?)
  `).run(ticket.id, req.user.id, message.trim(), internalFlag);

  db.prepare("UPDATE tickets SET updated_at = datetime('now') WHERE id = ?").run(ticket.id);

  if (!internalFlag) {
    if (req.user.role === 'employee' && ticket.assigned_to) {
      notify(ticket.assigned_to, `${ticket.ticket_number} numaralı ticket'a yeni yorum eklendi.`, ticket.id);
    } else if (req.user.role !== 'employee') {
      notify(ticket.created_by, `${ticket.ticket_number} numaralı ticket'ınıza IT ekibi tarafından yanıt verildi.`, ticket.id);
    }
  }

  const comment = db.prepare(`
    SELECT c.*, u.full_name AS author_name, u.role AS author_role FROM comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?
  `).get(result.lastInsertRowid);

  res.status(201).json({ comment: { ...comment, attachments: [] } });
}));

module.exports = router;
