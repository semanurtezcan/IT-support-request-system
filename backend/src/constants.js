// Roller
const ROLES = ['employee', 'it_staff', 'admin'];

// Öncelikler
const PRIORITIES = ['low', 'medium', 'high', 'critical'];
const PRIORITY_LABELS = { low: 'Düşük', medium: 'Orta', high: 'Yüksek', critical: 'Kritik' };

// Durumlar
const STATUSES = ['new', 'assigned', 'in_progress', 'waiting_user', 'resolved', 'closed'];
const STATUS_LABELS = {
  new: 'Yeni',
  assigned: 'Atandı',
  in_progress: 'İşlemde',
  waiting_user: 'Kullanıcıdan Yanıt Bekleniyor',
  resolved: 'Çözüldü',
  closed: 'Kapatıldı',
};

// IT personeli / Admin tarafından yapılabilecek genel durum geçişleri.
// Anahtar: mevcut durum, değer: geçilebilecek durumların listesi.
const STAFF_TRANSITIONS = {
  new: ['assigned', 'in_progress'],
  assigned: ['in_progress', 'waiting_user', 'resolved'],
  in_progress: ['waiting_user', 'resolved', 'assigned'],
  waiting_user: ['in_progress', 'resolved'],
  resolved: ['in_progress', 'closed'],
  closed: ['in_progress'],
};

// Çalışanın "Sorunum çözüldü" / "Sorun devam ediyor" aksiyonuyla yapabileceği geçişler.
// Sadece status === 'resolved' iken kullanılabilir.
const EMPLOYEE_RESOLUTION_TRANSITIONS = {
  confirm: { from: 'resolved', to: 'closed' },
  reopen: { from: 'resolved', to: 'in_progress' },
};

function canStaffTransition(from, to) {
  return Boolean(STAFF_TRANSITIONS[from] && STAFF_TRANSITIONS[from].includes(to));
}

function generateTicketNumber(db) {
  const year = new Date().getFullYear();
  const prefix = `TCK-${year}-`;
  const row = db
    .prepare("SELECT ticket_number FROM tickets WHERE ticket_number LIKE ? ORDER BY id DESC LIMIT 1")
    .get(`${prefix}%`);
  let next = 1;
  if (row) {
    const lastSeq = parseInt(row.ticket_number.split('-')[2], 10);
    next = lastSeq + 1;
  }
  return `${prefix}${String(next).padStart(6, '0')}`;
}

module.exports = {
  ROLES,
  PRIORITIES,
  PRIORITY_LABELS,
  STATUSES,
  STATUS_LABELS,
  STAFF_TRANSITIONS,
  EMPLOYEE_RESOLUTION_TRANSITIONS,
  canStaffTransition,
  generateTicketNumber,
};
