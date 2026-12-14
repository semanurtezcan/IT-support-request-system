const express = require('express');
const db = require('../db');
const { authenticate, authorize, asyncHandler, ApiError, asText } = require('../middleware');

const router = express.Router();
router.use(authenticate);

router.get('/', (req, res) => {
  const rows = db.prepare(`
    SELECT d.*,
      (SELECT COUNT(*) FROM users u WHERE u.department_id = d.id) AS user_count
    FROM departments d ORDER BY d.name
  `).all();
  res.json({ departments: rows });
});

router.post('/', authorize('admin'), asyncHandler(async (req, res) => {
  const name = asText(req.body.name);
  if (!name) throw new ApiError(400, 'Departman adı zorunludur.');
  const exists = db.prepare('SELECT id FROM departments WHERE name = ?').get(name);
  if (exists) throw new ApiError(409, 'Bu isimde bir departman zaten var.');
  const result = db.prepare('INSERT INTO departments (name) VALUES (?)').run(name);
  res.status(201).json({ department: db.prepare('SELECT * FROM departments WHERE id = ?').get(result.lastInsertRowid) });
}));

router.put('/:id', authorize('admin'), asyncHandler(async (req, res) => {
  const name = asText(req.body.name);
  if (!name) throw new ApiError(400, 'Departman adı zorunludur.');
  const dept = db.prepare('SELECT * FROM departments WHERE id = ?').get(req.params.id);
  if (!dept) throw new ApiError(404, 'Departman bulunamadı.');

  const duplicate = db.prepare('SELECT id FROM departments WHERE name = ? AND id != ?').get(name, dept.id);
  if (duplicate) throw new ApiError(409, 'Bu isimde bir departman zaten var.');

  db.prepare('UPDATE departments SET name = ? WHERE id = ?').run(name, dept.id);
  res.json({ department: db.prepare('SELECT * FROM departments WHERE id = ?').get(dept.id) });
}));

router.delete('/:id', authorize('admin'), asyncHandler(async (req, res) => {
  const dept = db.prepare('SELECT * FROM departments WHERE id = ?').get(req.params.id);
  if (!dept) throw new ApiError(404, 'Departman bulunamadı.');
  const inUse = db.prepare('SELECT COUNT(*) AS c FROM users WHERE department_id = ?').get(dept.id).c
    + db.prepare('SELECT COUNT(*) AS c FROM tickets WHERE department_id = ?').get(dept.id).c;
  if (inUse > 0) throw new ApiError(409, 'Bu departman kullanıcı veya ticket tarafından kullanıldığı için silinemez.');
  db.prepare('DELETE FROM departments WHERE id = ?').run(dept.id);
  res.json({ message: 'Departman silindi.' });
}));

module.exports = router;
