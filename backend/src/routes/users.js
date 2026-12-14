const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { authenticate, authorize, asyncHandler, ApiError, asText, asId, isEmail } = require('../middleware');
const { ROLES } = require('../constants');

const router = express.Router();
router.use(authenticate);

function publicUser(u) {
  if (!u) return null;
  const { password_hash, ...rest } = u;
  return rest;
}

// Departman alanı: gönderilmediyse mevcut değer korunur, boş/null ise departman kaldırılır,
// değer varsa gerçekten var olan bir departman olmalıdır.
function resolveDepartment(input, fallback) {
  if (input === undefined) return fallback;
  if (input === null || input === '') return null;
  const id = asId(input);
  if (!id || !db.prepare('SELECT id FROM departments WHERE id = ?').get(id)) {
    throw new ApiError(400, 'Geçersiz departman.');
  }
  return id;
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
  const text = (name) => (typeof req.query[name] === 'string' && req.query[name] !== '' ? req.query[name] : null);
  const role = text('role');
  const department_id = text('department_id');
  const search = text('search');
  const is_active = text('is_active');

  let query = `SELECT u.*, d.name AS department_name FROM users u LEFT JOIN departments d ON d.id = u.department_id WHERE 1=1`;
  const params = [];

  if (role) { query += ' AND u.role = ?'; params.push(role); }
  if (department_id) { query += ' AND u.department_id = ?'; params.push(department_id); }
  if (is_active !== null) { query += ' AND u.is_active = ?'; params.push(is_active === '1' ? 1 : 0); }
  if (search) { query += ' AND (u.full_name LIKE ? OR u.email LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
  query += ' ORDER BY u.created_at DESC, u.id DESC';

  const rows = db.prepare(query).all(...params).map(publicUser);
  res.json({ users: rows });
});

router.post('/', authorize('admin'), asyncHandler(async (req, res) => {
  const fullName = asText(req.body.full_name);
  const email = asText(req.body.email).toLowerCase();
  const { password, role } = req.body;
  if (!fullName || !email || typeof password !== 'string' || !password || !role) {
    throw new ApiError(400, 'Ad soyad, e-posta, şifre ve rol zorunludur.');
  }
  if (!ROLES.includes(role)) throw new ApiError(400, 'Geçersiz rol.');
  if (!isEmail(email)) throw new ApiError(400, 'Geçerli bir e-posta adresi girin.');
  if (password.length < 6) throw new ApiError(400, 'Şifre en az 6 karakter olmalıdır.');
  const departmentId = resolveDepartment(req.body.department_id, null);

  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) throw new ApiError(409, 'Bu e-posta adresiyle bir kullanıcı zaten var.');

  const hash = bcrypt.hashSync(password, 10);
  const result = db.prepare(`
    INSERT INTO users (full_name, email, password_hash, role, department_id, phone)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(fullName, email, hash, role, departmentId, asText(req.body.phone) || null);

  res.status(201).json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid)) });
}));

router.put('/:id', authorize('admin'), asyncHandler(async (req, res) => {
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!target) throw new ApiError(404, 'Kullanıcı bulunamadı.');

  const { role } = req.body;
  if (role && !ROLES.includes(role)) throw new ApiError(400, 'Geçersiz rol.');
  if (role && role !== 'admin' && target.role === 'admin' && req.user.id === target.id) {
    throw new ApiError(400, 'Kendi admin rolünüzü kaldıramazsınız.');
  }

  const emailInput = asText(req.body.email).toLowerCase();
  if (emailInput && !isEmail(emailInput)) throw new ApiError(400, 'Geçerli bir e-posta adresi girin.');
  const email = emailInput || target.email;
  if (email !== target.email) {
    const exists = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email, target.id);
    if (exists) throw new ApiError(409, 'Bu e-posta adresi zaten kullanılıyor.');
  }

  const departmentId = resolveDepartment(req.body.department_id, target.department_id);
  const phone = req.body.phone !== undefined ? (asText(req.body.phone) || null) : target.phone;

  db.prepare(`
    UPDATE users SET full_name = ?, email = ?, role = ?, department_id = ?, phone = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(asText(req.body.full_name) || target.full_name, email, role || target.role, departmentId, phone, target.id);

  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(target.id)) });
}));

router.put('/:id/status', authorize('admin'), asyncHandler(async (req, res) => {
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!target) throw new ApiError(404, 'Kullanıcı bulunamadı.');
  if (Number(req.params.id) === req.user.id) throw new ApiError(400, 'Kendi hesabınızı pasifleştiremezsiniz.');

  const { is_active } = req.body;
  db.prepare("UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?").run(is_active ? 1 : 0, target.id);
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(target.id)) });
}));

router.put('/:id/reset-password', authorize('admin'), asyncHandler(async (req, res) => {
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!target) throw new ApiError(404, 'Kullanıcı bulunamadı.');
  const { newPassword } = req.body;
  if (typeof newPassword !== 'string' || newPassword.length < 6) {
    throw new ApiError(400, 'Yeni şifre en az 6 karakter olmalıdır.');
  }

  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(hash, target.id);
  res.json({ message: 'Şifre sıfırlandı.' });
}));

module.exports = router;
