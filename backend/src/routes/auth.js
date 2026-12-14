const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { authenticate, asyncHandler, ApiError, asText, isEmail } = require('../middleware');

const router = express.Router();

function publicUser(u) {
  if (!u) return null;
  const { password_hash, ...rest } = u;
  return rest;
}

router.post('/login', asyncHandler(async (req, res) => {
  const email = asText(req.body.email).toLowerCase();
  const { password } = req.body;
  if (!email || typeof password !== 'string' || !password) throw new ApiError(400, 'E-posta ve şifre zorunludur.');

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    throw new ApiError(401, 'E-posta veya şifre hatalı.');
  }
  if (!user.is_active) {
    throw new ApiError(403, 'Hesabınız pasifleştirilmiş. Lütfen sistem yöneticinizle iletişime geçin.');
  }

  const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

  res.json({ token, user: publicUser(user) });
}));

router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

router.put('/profile', authenticate, asyncHandler(async (req, res) => {
  const fullName = asText(req.body.full_name);
  if (!fullName) throw new ApiError(400, 'Ad soyad boş olamaz.');

  const emailInput = asText(req.body.email).toLowerCase();
  if (emailInput && !isEmail(emailInput)) throw new ApiError(400, 'Geçerli bir e-posta adresi girin.');
  const email = emailInput || req.user.email;

  if (email !== req.user.email) {
    const exists = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email, req.user.id);
    if (exists) throw new ApiError(409, 'Bu e-posta adresi zaten kullanılıyor.');
  }

  db.prepare(`
    UPDATE users SET full_name = ?, phone = ?, email = ?, updated_at = datetime('now') WHERE id = ?
  `).run(fullName, asText(req.body.phone) || null, email, req.user.id);

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: publicUser(updated) });
}));

router.put('/password', authenticate, asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || !currentPassword || !newPassword) {
    throw new ApiError(400, 'Mevcut ve yeni şifre zorunludur.');
  }
  if (newPassword.length < 6) throw new ApiError(400, 'Yeni şifre en az 6 karakter olmalıdır.');

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(currentPassword, user.password_hash)) {
    throw new ApiError(401, 'Mevcut şifre hatalı.');
  }

  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(hash, req.user.id);
  res.json({ message: 'Şifreniz güncellendi.' });
}));

module.exports = router;
