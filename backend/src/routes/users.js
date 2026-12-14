const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { authenticate, authorize, asyncHandler, ApiError } = require('../middleware');
const { ROLES } = require('../constants');

const router = express.Router();
router.use(authenticate);

function publicUser(u) {
  if (!u) return null;
  const { password_hash, ...rest } = u;
  return rest;
}

// IT personeline atama yapabilmek için hafif liste (IT Staff + Admin erişebilir)
router.get('/it-staff', authorize('it_staff', 'admin'), (req, res) => {
  const rows = db.prepare(`
    SELECT id, full_name, email,
      (SELECT COUNT(*) FROM tickets t WHERE t.assigned_to = users.id AND t.status NOT IN ('resolved','closed')) AS open_ticket_count
    FROM users WHERE role = 'it_staff' AND is_active = 1 ORDER BY full_name
  `).all();
  res.json({ users: rows });
});

router.get('/', authorize('admin'), (req, res) => {
  const { role, department_id, search, is_active } = req.query;
  let query = `SELECT u.*, d.name AS department_name FROM users u LEFT JOIN departments d ON d.id = u.department_id WHERE 1=1`;
  const params = [];

  if (role) { query += ' AND u.role = ?'; params.push(role); }
  if (department_id) { query += ' AND u.department_id = ?'; params.push(department_id); }
  if (is_active !== undefined && is_active !== '') { query += ' AND u.is_active = ?'; params.push(is_active === '1' ? 1 : 0); }
  if (search) { query += ' AND (u.full_name LIKE ? OR u.email LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
  query += ' ORDER BY u.created_at DESC';

  const rows = db.prepare(query).all(...params).map(publicUser);
  res.json({ users: rows });
});

router.post('/', authorize('admin'), asyncHandler(async (req, res) => {
  const { full_name, email, password, role, department_id, phone } = req.body;
  if (!full_name || !email || !password || !role) {
    throw new ApiError(400, 'Ad soyad, e-posta, şifre ve rol zorunludur.');
  }
  if (!ROLES.includes(role)) throw new ApiError(400, 'Geçersiz rol.');
  if (password.length < 6) throw new ApiError(400, 'Şifre en az 6 karakter olmalıdır.');

  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase().trim());
  if (exists) throw new ApiError(409, 'Bu e-posta adresiyle bir kullanıcı zaten var.');

  const hash = bcrypt.hashSync(password, 10);
  const result = db.prepare(`
    INSERT INTO users (full_name, email, password_hash, role, department_id, phone)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(full_name.trim(), email.toLowerCase().trim(), hash, role, department_id || null, phone || null);

  res.status(201).json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid)) });
}));

router.put('/:id', authorize('admin'), asyncHandler(async (req, res) => {
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!target) throw new ApiError(404, 'Kullanıcı bulunamadı.');

  const { full_name, email, role, department_id, phone } = req.body;
  if (role && !ROLES.includes(role)) throw new ApiError(400, 'Geçersiz rol.');
  if (role && role !== 'admin' && target.role === 'admin' && req.user.id === target.id) {
    throw new ApiError(400, 'Kendi admin rolünüzü kaldıramazsınız.');
  }
  if (email && email.toLowerCase().trim() !== target.email) {
    const exists = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email.toLowerCase().trim(), req.params.id);
    if (exists) throw new ApiError(409, 'Bu e-posta adresi zaten kullanılıyor.');
  }

  db.prepare(`
    UPDATE users SET full_name = ?, email = ?, role = ?, department_id = ?, phone = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    full_name ? full_name.trim() : target.full_name,
    email ? email.toLowerCase().trim() : target.email,
    role || target.role,
    department_id !== undefined ? department_id : target.department_id,
    phone !== undefined ? phone : target.phone,
    req.params.id
  );

  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id)) });
}));

router.put('/:id/status', authorize('admin'), asyncHandler(async (req, res) => {
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!target) throw new ApiError(404, 'Kullanıcı bulunamadı.');
  if (Number(req.params.id) === req.user.id) throw new ApiError(400, 'Kendi hesabınızı pasifleştiremezsiniz.');

  const { is_active } = req.body;
  db.prepare("UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?").run(is_active ? 1 : 0, req.params.id);
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id)) });
}));

router.put('/:id/reset-password', authorize('admin'), asyncHandler(async (req, res) => {
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!target) throw new ApiError(404, 'Kullanıcı bulunamadı.');
  const { newPassword } = req.body;
  if (!newPassword || newPassword.length < 6) throw new ApiError(400, 'Yeni şifre en az 6 karakter olmalıdır.');

  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(hash, req.params.id);
  res.json({ message: 'Şifre sıfırlandı.' });
}));

module.exports = router;
