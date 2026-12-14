const jwt = require('jsonwebtoken');
const db = require('./db');

function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Oturum bulunamadı, lütfen giriş yapın.' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.id);

    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'Hesabınız bulunamadı veya pasifleştirilmiş.' });
    }

    delete user.password_hash;
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Oturum geçersiz veya süresi dolmuş, lütfen tekrar giriş yapın.' });
  }
}

// Kullanım: authorize('admin'), authorize('admin', 'it_staff') ...
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Bu işlem için yetkiniz bulunmuyor.' });
    }
    next();
  };
}

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

// Genel hata yakalayıcı (route'larda throw edilen { status, message } nesnelerini de karşılar)
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  console.error(err);
  const status = err.status || 500;
  const message = err.message || 'Sunucu hatası oluştu.';
  res.status(status).json({ error: message });
}

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

module.exports = { authenticate, authorize, asyncHandler, errorHandler, ApiError };
