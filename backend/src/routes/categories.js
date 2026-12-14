const express = require('express');
const db = require('../db');
const { authenticate, authorize, asyncHandler, ApiError, asText } = require('../middleware');

const router = express.Router();
router.use(authenticate);

router.get('/', (req, res) => {
  const includeInactive = req.query.all === '1' && req.user.role !== 'employee';
  const rows = includeInactive
    ? db.prepare(`
        SELECT c.*, (SELECT COUNT(*) FROM tickets t WHERE t.category_id = c.id) AS ticket_count
        FROM categories c ORDER BY c.name
      `).all()
    : db.prepare(`
        SELECT c.*, (SELECT COUNT(*) FROM tickets t WHERE t.category_id = c.id) AS ticket_count
        FROM categories c WHERE c.is_active = 1 ORDER BY c.name
      `).all();
  res.json({ categories: rows });
});

router.post('/', authorize('admin'), asyncHandler(async (req, res) => {
  const name = asText(req.body.name);
  if (!name) throw new ApiError(400, 'Kategori adı zorunludur.');
  const exists = db.prepare('SELECT id FROM categories WHERE name = ?').get(name);
  if (exists) throw new ApiError(409, 'Bu isimde bir kategori zaten var.');
  const result = db.prepare('INSERT INTO categories (name) VALUES (?)').run(name);
  res.status(201).json({ category: db.prepare('SELECT * FROM categories WHERE id = ?').get(result.lastInsertRowid) });
}));

router.put('/:id', authorize('admin'), asyncHandler(async (req, res) => {
  const cat = db.prepare('SELECT * FROM categories WHERE id = ?').get(req.params.id);
  if (!cat) throw new ApiError(404, 'Kategori bulunamadı.');

  const { name, is_active } = req.body;
  if (name !== undefined && !asText(name)) throw new ApiError(400, 'Kategori adı boş olamaz.');
  const newName = name !== undefined ? asText(name) : cat.name;
  const newActive = is_active !== undefined ? (is_active ? 1 : 0) : cat.is_active;

  const duplicate = db.prepare('SELECT id FROM categories WHERE name = ? AND id != ?').get(newName, cat.id);
  if (duplicate) throw new ApiError(409, 'Bu isimde bir kategori zaten var.');

  db.prepare('UPDATE categories SET name = ?, is_active = ? WHERE id = ?').run(newName, newActive, cat.id);
  res.json({ category: db.prepare('SELECT * FROM categories WHERE id = ?').get(cat.id) });
}));

router.delete('/:id', authorize('admin'), asyncHandler(async (req, res) => {
  const cat = db.prepare('SELECT * FROM categories WHERE id = ?').get(req.params.id);
  if (!cat) throw new ApiError(404, 'Kategori bulunamadı.');
  const inUse = db.prepare('SELECT COUNT(*) AS c FROM tickets WHERE category_id = ?').get(cat.id).c;
  if (inUse > 0) {
    db.prepare('UPDATE categories SET is_active = 0 WHERE id = ?').run(cat.id);
    return res.json({ message: 'Kategori kullanımda olduğu için silinemedi, bunun yerine pasifleştirildi.' });
  }
  db.prepare('DELETE FROM categories WHERE id = ?').run(cat.id);
  res.json({ message: 'Kategori silindi.' });
}));

module.exports = router;
