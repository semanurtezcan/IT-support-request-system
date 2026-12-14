const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const db = require('../db');
const { authenticate, asyncHandler, ApiError } = require('../middleware');
const { getTicketOr404 } = require('../services');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_MIME = new Set([
  'image/png', 'image/jpeg', 'image/gif', 'image/webp',
  'application/pdf', 'text/plain', 'text/csv',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip', 'application/x-zip-compressed',
]);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (req, file, cb) => {
    if (ALLOWED_MIME.has(file.mimetype)) return cb(null, true);
    cb(new Error('Desteklenmeyen dosya türü.'));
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
    WHERE a.ticket_id = ? AND a.comment_id IS NULL ORDER BY a.created_at DESC
  `).all(ticket.id);
  res.json({ attachments: rows });
});

router.post('/', (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) return next(new ApiError(400, err.message || 'Dosya yüklenemedi.'));
    next();
  });
}, asyncHandler(async (req, res) => {
  const ticket = getTicketOr404(req.params.ticketId);
  assertAccess(ticket, req.user);
  if (!req.file) throw new ApiError(400, 'Dosya bulunamadı.');

  const commentId = req.body.comment_id || null;
  const result = db.prepare(`
    INSERT INTO attachments (ticket_id, comment_id, uploaded_by, file_name, stored_name, file_size, mime_type)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(ticket.id, commentId, req.user.id, req.file.originalname, req.file.filename, req.file.size, req.file.mimetype);

  db.prepare("UPDATE tickets SET updated_at = datetime('now') WHERE id = ?").run(ticket.id);

  res.status(201).json({ attachment: db.prepare('SELECT * FROM attachments WHERE id = ?').get(result.lastInsertRowid) });
}));

router.get('/:attachmentId/download', (req, res) => {
  const attachment = db.prepare('SELECT * FROM attachments WHERE id = ?').get(req.params.attachmentId);
  if (!attachment) throw new ApiError(404, 'Dosya bulunamadı.');
  const ticket = getTicketOr404(attachment.ticket_id);
  assertAccess(ticket, req.user);

  const filePath = path.join(UPLOAD_DIR, attachment.stored_name);
  if (!fs.existsSync(filePath)) throw new ApiError(404, 'Dosya sunucuda bulunamadı.');
  res.download(filePath, attachment.file_name);
});

module.exports = router;
