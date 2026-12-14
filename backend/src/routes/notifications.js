const express = require('express');
const db = require('../db');
const { authenticate } = require('../middleware');

const router = express.Router();
router.use(authenticate);

router.get('/', (req, res) => {
  const rows = db.prepare(`
    SELECT n.*, t.ticket_number, t.title AS ticket_title
    FROM notifications n LEFT JOIN tickets t ON t.id = n.ticket_id
    WHERE n.user_id = ? ORDER BY n.created_at DESC LIMIT 100
  `).all(req.user.id);
  const unreadCount = db.prepare('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0').get(req.user.id).c;
  res.json({ notifications: rows, unreadCount });
});

router.put('/:id/read', (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ message: 'İşaretlendi.' });
});

router.put('/read-all', (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0').run(req.user.id);
  res.json({ message: 'Tüm bildirimler okundu olarak işaretlendi.' });
});

module.exports = router;
