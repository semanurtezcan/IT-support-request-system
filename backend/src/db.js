const path = require('path');
const bcrypt = require('bcryptjs');
const { DatabaseSync } = require('node:sqlite');
const { STATUS_LABELS } = require('./constants');

// Varsayılan konum backend/itdesk.sqlite; testler geçici bir dosya kullanabilsin diye DB_PATH ile değiştirilebilir.
const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'itdesk.sqlite');
const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

// ---------------------------------------------------------------------------
// ŞEMA
// ---------------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS departments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL UNIQUE,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS categories (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL UNIQUE,
  is_active   INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name      TEXT NOT NULL,
  email          TEXT NOT NULL UNIQUE,
  password_hash  TEXT NOT NULL,
  role           TEXT NOT NULL CHECK(role IN ('employee','it_staff','admin')),
  department_id  INTEGER REFERENCES departments(id),
  phone          TEXT,
  is_active      INTEGER NOT NULL DEFAULT 1,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tickets (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_number   TEXT NOT NULL UNIQUE,
  title           TEXT NOT NULL,
  description     TEXT NOT NULL,
  category_id     INTEGER REFERENCES categories(id),
  priority        TEXT NOT NULL CHECK(priority IN ('low','medium','high','critical')) DEFAULT 'medium',
  status          TEXT NOT NULL CHECK(status IN ('new','assigned','in_progress','waiting_user','resolved','closed')) DEFAULT 'new',
  created_by      INTEGER NOT NULL REFERENCES users(id),
  department_id   INTEGER REFERENCES departments(id),
  assigned_to     INTEGER REFERENCES users(id),
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at     TEXT,
  closed_at       TEXT
);

CREATE TABLE IF NOT EXISTS comments (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id    INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  message      TEXT NOT NULL,
  is_internal  INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS attachments (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id     INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  comment_id    INTEGER REFERENCES comments(id) ON DELETE CASCADE,
  uploaded_by   INTEGER NOT NULL REFERENCES users(id),
  file_name     TEXT NOT NULL,
  stored_name   TEXT NOT NULL,
  file_size     INTEGER,
  mime_type     TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id),
  ticket_id   INTEGER REFERENCES tickets(id) ON DELETE CASCADE,
  message     TEXT NOT NULL,
  is_read     INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ticket_history (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id   INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  changed_by  INTEGER NOT NULL REFERENCES users(id),
  field_name  TEXT NOT NULL,
  old_value   TEXT,
  new_value   TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
CREATE INDEX IF NOT EXISTS idx_tickets_created_by ON tickets(created_by);
CREATE INDEX IF NOT EXISTS idx_tickets_assigned_to ON tickets(assigned_to);
CREATE INDEX IF NOT EXISTS idx_comments_ticket ON comments(ticket_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_history_ticket ON ticket_history(ticket_id);
`);

// ---------------------------------------------------------------------------
// İLK VERİ (yalnızca veritabanı boşsa çalışır)
// ---------------------------------------------------------------------------
const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;

if (userCount === 0) {
  console.log('İlk kurulum tespit edildi, örnek veriler ekleniyor...');

  const insertDept = db.prepare('INSERT INTO departments (name) VALUES (?)');
  const deptIds = {};
  ['Bilgi Teknolojileri', 'İnsan Kaynakları', 'Muhasebe / Finans', 'Satış', 'Pazarlama', 'Operasyon']
    .forEach((name) => { deptIds[name] = insertDept.run(name).lastInsertRowid; });

  const insertCat = db.prepare('INSERT INTO categories (name) VALUES (?)');
  const catIds = {};
  ['Donanım', 'Yazılım', 'Ağ / İnternet', 'E-posta', 'Hesap / Şifre', 'Yazıcı', 'Diğer']
    .forEach((name) => { catIds[name] = insertCat.run(name).lastInsertRowid; });

  const insertUser = db.prepare(`
    INSERT INTO users (full_name, email, password_hash, role, department_id, phone)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const hash = (p) => bcrypt.hashSync(p, 10);

  const adminId = insertUser.run('Sistem Yöneticisi', 'admin@sirket.com', hash('Admin123!'), 'admin', deptIds['Bilgi Teknolojileri'], '0212 000 00 01').lastInsertRowid;
  const it1 = insertUser.run('Ahmet Yılmaz', 'ahmet.yilmaz@sirket.com', hash('Personel123!'), 'it_staff', deptIds['Bilgi Teknolojileri'], '0212 000 00 02').lastInsertRowid;
  const it2 = insertUser.run('Elif Demir', 'elif.demir@sirket.com', hash('Personel123!'), 'it_staff', deptIds['Bilgi Teknolojileri'], '0212 000 00 03').lastInsertRowid;
  const emp1 = insertUser.run('Mehmet Kaya', 'mehmet.kaya@sirket.com', hash('Calisan123!'), 'employee', deptIds['Satış'], '0212 000 00 04').lastInsertRowid;
  const emp2 = insertUser.run('Ayşe Şahin', 'ayse.sahin@sirket.com', hash('Calisan123!'), 'employee', deptIds['Muhasebe / Finans'], '0212 000 00 05').lastInsertRowid;

  const insertTicket = db.prepare(`
    INSERT INTO tickets (ticket_number, title, description, category_id, priority, status, created_by, department_id, assigned_to, created_at, updated_at, resolved_at, closed_at)
    VALUES (@ticket_number, @title, @description, @category_id, @priority, @status, @created_by, @department_id, @assigned_to, @created_at, @updated_at, @resolved_at, @closed_at)
  `);
  const insertComment = db.prepare(`
    INSERT INTO comments (ticket_id, user_id, message, is_internal, created_at) VALUES (?, ?, ?, ?, ?)
  `);
  const insertHistory = db.prepare(`
    INSERT INTO ticket_history (ticket_id, changed_by, field_name, old_value, new_value, created_at) VALUES (?, ?, ?, ?, ?, ?)
  `);

  const daysAgo = (n, h = 9) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    d.setHours(h, 0, 0, 0);
    return d.toISOString().slice(0, 19).replace('T', ' ');
  };

  // Ticket numaraları içinde bulunulan yılla üretilir; geçmiş kayıtları uygulamanın çalışma
  // anındaki biçimle aynıdır (durumlar Türkçe etiketlerle yazılır).
  const year = new Date().getFullYear();
  const number = (n) => `TCK-${year}-${String(n).padStart(6, '0')}`;
  const S = STATUS_LABELS;

  const t1 = insertTicket.run({
    ticket_number: number(1), title: 'Bilgisayarım açılmıyor', description: 'Bu sabah bilgisayarımı açmaya çalıştım ama güç düğmesine bastığımda hiçbir tepki vermiyor. Kablo bağlantılarını kontrol ettim, priz çalışıyor.',
    category_id: catIds['Donanım'], priority: 'critical', status: 'assigned',
    created_by: emp1, department_id: deptIds['Satış'], assigned_to: it1,
    created_at: daysAgo(2), updated_at: daysAgo(2, 11), resolved_at: null, closed_at: null,
  }).lastInsertRowid;
  insertHistory.run(t1, emp1, 'created', null, number(1), daysAgo(2));
  insertHistory.run(t1, it1, 'assigned_to', null, 'Ahmet Yılmaz', daysAgo(2, 11));
  insertHistory.run(t1, it1, 'status', S.new, S.assigned, daysAgo(2, 11));

  const t2 = insertTicket.run({
    ticket_number: number(2), title: 'Outlook e-posta gönderemiyorum', description: 'Outlook üzerinden e-posta göndermeye çalıştığımda "gönderilemedi" hatası alıyorum. Gelen kutusu normal çalışıyor, sadece gönderim yapamıyorum.',
    category_id: catIds['E-posta'], priority: 'high', status: 'in_progress',
    created_by: emp2, department_id: deptIds['Muhasebe / Finans'], assigned_to: it2,
    created_at: daysAgo(3), updated_at: daysAgo(1, 14), resolved_at: null, closed_at: null,
  }).lastInsertRowid;
  insertComment.run(t2, emp2, 'Hata mesajının ekran görüntüsünü de ekleyebilirim, gerekirse haber verin.', 0, daysAgo(3, 10));
  insertComment.run(t2, it2, 'Merhaba, hesap ayarlarınızı kontrol ediyorum. SMTP sunucu limitine takılmış olabilir.', 0, daysAgo(1, 14));
  insertHistory.run(t2, emp2, 'created', null, number(2), daysAgo(3));
  insertHistory.run(t2, it2, 'assigned_to', null, 'Elif Demir', daysAgo(3, 11));
  insertHistory.run(t2, it2, 'status', S.new, S.assigned, daysAgo(3, 11));
  insertHistory.run(t2, it2, 'status', S.assigned, S.in_progress, daysAgo(1, 14));

  const t3 = insertTicket.run({
    ticket_number: number(3), title: 'Yazıcıya bağlanamıyorum', description: '3. kattaki ağ yazıcısına belgelerimi gönderemiyorum, "yazıcı bulunamadı" hatası alıyorum.',
    category_id: catIds['Yazıcı'], priority: 'medium', status: 'resolved',
    created_by: emp1, department_id: deptIds['Satış'], assigned_to: it1,
    created_at: daysAgo(5), updated_at: daysAgo(4, 16), resolved_at: daysAgo(4, 16), closed_at: null,
  }).lastInsertRowid;
  insertComment.run(t3, it1, 'Yazıcı sürücüsünü yeniden kurdum, artık listede görünmeli. Deneyip onaylar mısınız?', 0, daysAgo(4, 16));
  insertHistory.run(t3, emp1, 'created', null, number(3), daysAgo(5));
  insertHistory.run(t3, it1, 'assigned_to', null, 'Ahmet Yılmaz', daysAgo(5, 10));
  insertHistory.run(t3, it1, 'status', S.new, S.assigned, daysAgo(5, 10));
  insertHistory.run(t3, it1, 'status', S.assigned, S.in_progress, daysAgo(5, 12));
  insertHistory.run(t3, it1, 'status', S.in_progress, S.resolved, daysAgo(4, 16));

  const t4 = insertTicket.run({
    ticket_number: number(4), title: 'Şifremi unuttum', description: 'Şirket portalına giriş yapamıyorum, şifremi unuttum ve sıfırlama e-postası gelmedi.',
    category_id: catIds['Hesap / Şifre'], priority: 'medium', status: 'new',
    created_by: emp2, department_id: deptIds['Muhasebe / Finans'], assigned_to: null,
    created_at: daysAgo(0, 8), updated_at: daysAgo(0, 8), resolved_at: null, closed_at: null,
  }).lastInsertRowid;
  insertHistory.run(t4, emp2, 'created', null, number(4), daysAgo(0, 8));

  const t5 = insertTicket.run({
    ticket_number: number(5), title: 'VPN bağlantı sorunu', description: 'Evden çalışırken VPN bağlantısı sürekli kopuyor, ortalama 10 dakikada bir yeniden bağlanmam gerekiyor.',
    category_id: catIds['Ağ / İnternet'], priority: 'high', status: 'closed',
    created_by: emp1, department_id: deptIds['Satış'], assigned_to: it2,
    created_at: daysAgo(7), updated_at: daysAgo(6, 12), resolved_at: daysAgo(6, 10), closed_at: daysAgo(6, 12),
  }).lastInsertRowid;
  insertComment.run(t5, it2, 'VPN istemcisini güncelledim, kararlılık sorunu giderilmiş olmalı.', 0, daysAgo(6, 10));
  insertHistory.run(t5, emp1, 'created', null, number(5), daysAgo(7));
  insertHistory.run(t5, it2, 'assigned_to', null, 'Elif Demir', daysAgo(7, 10));
  insertHistory.run(t5, it2, 'status', S.new, S.assigned, daysAgo(7, 10));
  insertHistory.run(t5, it2, 'status', S.assigned, S.in_progress, daysAgo(7, 11));
  insertHistory.run(t5, it2, 'status', S.in_progress, S.resolved, daysAgo(6, 10));
  insertHistory.run(t5, emp1, 'status', S.resolved, S.closed, daysAgo(6, 12));

  console.log('Örnek veriler eklendi: 1 admin, 2 IT personeli, 2 çalışan, 5 örnek ticket.');
  console.log('Demo giriş bilgileri için ana README.md dosyasına bakın.');
}

module.exports = db;
