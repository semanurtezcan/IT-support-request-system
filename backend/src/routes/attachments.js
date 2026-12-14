const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const db = require('../db');
const { authenticate, asyncHandler, ApiError, asId } = require('../middleware');
const { getTicketOr404 } = require('../services');

// Varsayılan konum backend/uploads; testler geçici bir klasör kullanabilsin diye UPLOAD_DIR ile değiştirilebilir.
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const ALLOWED_MIME = new Set([
  'image/png', 'image/jpeg', 'image/gif', 'image/webp',
  'application/pdf', 'text/plain', 'text/csv',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip', 'application/x-zip-compressed',
]);

// Tarayıcılar dosya adını UTF-8 gönderir ancak multipart ayrıştırıcı bunu latin1 sanıp yanlış çözer
// ("Ekran görüntüsü" → "Ekran gÃ¶rÃ¼ntÃ¼sÃ¼"). Bozulmuş adı tekrar UTF-8 olarak yorumlayıp düzeltir.
function fixFileName(name) {
  if (!name || /[^\u0000-ÿ]/.test(name)) return name; // 0xFF üstü karakter varsa ad zaten doğru çözülmüştür
  const decoded = Buffer.from(name, 'latin1').toString('utf8');
  return decoded.includes('�') ? name : decoded;
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (req, file, cb) => {
    file.originalname = fixFileName(file.originalname);
    if (ALLOWED_MIME.has(file.mimetype)) return cb(null, true);
    cb(new ApiError(400, 'Desteklenmeyen dosya türü.'));
  },
});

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
  const rows = db.prepare(`
    SELECT a.*, u.full_name AS uploaded_by_name FROM attachments a
    JOIN users u ON u.id = a.uploaded_by
    WHERE a.ticket_id = ? AND a.comment_id IS NULL ORDER BY a.created_at DESC, a.id DESC
  `).all(ticket.id);
  res.json({ attachments: rows });
});

router.post('/', (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof ApiError) return next(err);
    if (err.code === 'LIMIT_FILE_SIZE') {
      return next(new ApiError(400, `Dosya boyutu en fazla ${MAX_FILE_SIZE / 1024 / 1024} MB olabilir.`));
    }
    next(new ApiError(400, 'Dosya yüklenemedi.'));
  });
}, asyncHandler(async (req, res) => {
  try {
    const ticket = getTicketOr404(req.params.ticketId);
    assertAccess(ticket, req.user);
    if (!req.file) throw new ApiError(400, 'Dosya bulunamadı.');

    // Dosya bir yoruma bağlanıyorsa: yorum bu ticket'a ait olmalı; çalışan dahili notlara dosya ekleyemez.
    let commentId = null;
    if (req.body.comment_id !== undefined && req.body.comment_id !== '') {
      commentId = asId(req.body.comment_id);
      const comment = commentId && db.prepare('SELECT id, is_internal FROM comments WHERE id = ? AND ticket_id = ?').get(commentId, ticket.id);
      if (!comment || (comment.is_internal && req.user.role === 'employee')) {
        throw new ApiError(400, 'Geçersiz yorum.');
      }
    }

    const result = db.prepare(`
      INSERT INTO attachments (ticket_id, comment_id, uploaded_by, file_name, stored_name, file_size, mime_type)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(ticket.id, commentId, req.user.id, req.file.originalname, req.file.filename, req.file.size, req.file.mimetype);

    db.prepare("UPDATE tickets SET updated_at = datetime('now') WHERE id = ?").run(ticket.id);

    res.status(201).json({ attachment: db.prepare('SELECT * FROM attachments WHERE id = ?').get(result.lastInsertRowid) });
  } catch (err) {
    // Kayıt oluşturulamadıysa diskte sahipsiz dosya kalmasın
    if (req.file) fs.unlink(req.file.path, () => {});
    throw err;
  }
}));

router.get('/:attachmentId/download', (req, res) => {
  const attachment = db.prepare('SELECT * FROM attachments WHERE id = ?').get(req.params.attachmentId);
  if (!attachment || attachment.ticket_id !== Number(req.params.ticketId)) throw new ApiError(404, 'Dosya bulunamadı.');
  const ticket = getTicketOr404(attachment.ticket_id);
  assertAccess(ticket, req.user);

  // Dahili nota bağlı dosyalar çalışana kapalıdır
  if (req.user.role === 'employee' && attachment.comment_id) {
    const comment = db.prepare('SELECT is_internal FROM comments WHERE id = ?').get(attachment.comment_id);
    if (comment && comment.is_internal) throw new ApiError(404, 'Dosya bulunamadı.');
  }

  const filePath = path.join(UPLOAD_DIR, attachment.stored_name);
  if (!fs.existsSync(filePath)) throw new ApiError(404, 'Dosya sunucuda bulunamadı.');
  res.download(filePath, attachment.file_name);
});

module.exports = router;
