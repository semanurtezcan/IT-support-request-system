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

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ---------------------------------------------------------------------------
// Girdi yardımcıları: istemciden gelen değerler her tipte olabilir (sayı, nesne, dizi...).
// Bunlar sayesinde ".trim is not a function" gibi durumlar 500 yerine 400 ile sonuçlanır.
// ---------------------------------------------------------------------------

// Yalnızca metin kabul eder ve baştaki/sondaki boşlukları atar; metin değilse '' döner.
function asText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// Pozitif tam sayı kimliği döner ("12" gibi metinler de kabul edilir); geçersizse null.
function asId(value) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return Number.isInteger(n) && n > 0 ? n : null;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function isEmail(value) {
  return typeof value === 'string' && EMAIL_PATTERN.test(value.trim());
}

// Genel hata yakalayıcı. Bilerek fırlatılan ApiError mesajları kullanıcıya gösterilir;
// beklenmeyen hataların ayrıntısı yalnızca sunucu loguna yazılır, istemciye sızdırılmaz.
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: err.message });
  }
  // body-parser: bozuk veya çok büyük JSON gövdesi
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'İstek gövdesi geçerli bir JSON değil.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'İstek gövdesi çok büyük.' });
  }

  console.error(err);
  res.status(500).json({ error: 'Sunucu hatası oluştu.' });
}

module.exports = { authenticate, authorize, asyncHandler, errorHandler, ApiError, asText, asId, isEmail };
