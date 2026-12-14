const db = require('./db');

function notify(userId, message, ticketId = null) {
  if (!userId) return;
  db.prepare('INSERT INTO notifications (user_id, ticket_id, message) VALUES (?, ?, ?)').run(userId, ticketId, message);
}

function logHistory(ticketId, changedBy, fieldName, oldValue, newValue) {
  db.prepare(`
    INSERT INTO ticket_history (ticket_id, changed_by, field_name, old_value, new_value)
    VALUES (?, ?, ?, ?, ?)
  `).run(ticketId, changedBy, fieldName, oldValue == null ? null : String(oldValue), newValue == null ? null : String(newValue));
}

// Ticket satırını, ilişkili isimlerle birlikte API'ye uygun hale getirir.
const TICKET_SELECT = `
  SELECT
    t.*,
    c.name AS category_name,
    d.name AS department_name,
    creator.full_name AS created_by_name,
    creator.email AS created_by_email,
    assignee.full_name AS assigned_to_name
  FROM tickets t
  LEFT JOIN categories c ON c.id = t.category_id
  LEFT JOIN departments d ON d.id = t.department_id
  LEFT JOIN users creator ON creator.id = t.created_by
  LEFT JOIN users assignee ON assignee.id = t.assigned_to
`;

function getTicketOr404(id) {
  const ticket = db.prepare(`${TICKET_SELECT} WHERE t.id = ?`).get(id);
  return ticket || null;
}

function notifyItStaffAndAdmins(message, ticketId, exceptUserId = null) {
  const staff = db.prepare("SELECT id FROM users WHERE role IN ('it_staff','admin') AND is_active = 1").all();
  staff.forEach((u) => {
    if (u.id !== exceptUserId) notify(u.id, message, ticketId);
  });
}

module.exports = { notify, logHistory, TICKET_SELECT, getTicketOr404, notifyItStaffAndAdmins };
