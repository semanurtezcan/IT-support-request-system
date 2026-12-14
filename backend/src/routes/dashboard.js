const express = require('express');
const db = require('../db');
const { authenticate, authorize } = require('../middleware');
const { STATUSES, PRIORITIES, STATUS_LABELS, PRIORITY_LABELS } = require('../constants');
const { TICKET_SELECT } = require('../services');

const router = express.Router();
router.use(authenticate);

router.get('/admin', authorize('admin'), (req, res) => {
  const total = db.prepare('SELECT COUNT(*) AS c FROM tickets').get().c;

  const byStatus = STATUSES.map((s) => ({
    key: s, label: STATUS_LABELS[s],
    count: db.prepare('SELECT COUNT(*) AS c FROM tickets WHERE status = ?').get(s).c,
  }));

  const byPriority = PRIORITIES.map((p) => ({
    key: p, label: PRIORITY_LABELS[p],
    count: db.prepare('SELECT COUNT(*) AS c FROM tickets WHERE priority = ?').get(p).c,
  }));

  const byCategory = db.prepare(`
    SELECT c.name AS label, COUNT(t.id) AS count
    FROM categories c LEFT JOIN tickets t ON t.category_id = c.id
    GROUP BY c.id ORDER BY count DESC
  `).all();

  const avgRow = db.prepare(`
    SELECT AVG((julianday(resolved_at) - julianday(created_at)) * 24) AS avg_hours
    FROM tickets WHERE resolved_at IS NOT NULL
  `).get();

  const openCount = db.prepare("SELECT COUNT(*) AS c FROM tickets WHERE status NOT IN ('resolved','closed')").get().c;
  const closedCount = total - openCount;

  const recentTickets = db.prepare(`${TICKET_SELECT} ORDER BY t.created_at DESC LIMIT 8`).all();

  const itWorkload = db.prepare(`
    SELECT u.id, u.full_name,
      SUM(CASE WHEN t.status NOT IN ('resolved','closed') THEN 1 ELSE 0 END) AS open_count,
      SUM(CASE WHEN t.status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress_count,
      COUNT(t.id) AS total_count
    FROM users u LEFT JOIN tickets t ON t.assigned_to = u.id
    WHERE u.role = 'it_staff' AND u.is_active = 1
    GROUP BY u.id ORDER BY open_count DESC
  `).all();

  res.json({
    total, openCount, closedCount,
    avgResolutionHours: avgRow.avg_hours ? Math.round(avgRow.avg_hours * 10) / 10 : null,
    byStatus, byPriority, byCategory, recentTickets, itWorkload,
  });
});

router.get('/my-workload', authorize('it_staff', 'admin'), (req, res) => {
  const byStatus = STATUSES.map((s) => ({
    key: s, label: STATUS_LABELS[s],
    count: db.prepare('SELECT COUNT(*) AS c FROM tickets WHERE assigned_to = ? AND status = ?').get(req.user.id, s).c,
  }));
  const tickets = db.prepare(`
    ${TICKET_SELECT} WHERE t.assigned_to = ? AND t.status NOT IN ('closed')
    ORDER BY CASE t.priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, t.updated_at DESC
  `).all(req.user.id);

  res.json({ byStatus, tickets });
});

module.exports = router;
