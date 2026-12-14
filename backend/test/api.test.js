'use strict';
// API entegrasyon testleri — Node'un yerleşik test çalıştırıcısı ile: `npm test`
//
// Her çalıştırmada geçici bir veritabanı ve yükleme klasörü kullanılır (otomatik seed ile
// demo hesaplar yüklenir); gerçek verilere dokunulmaz. Sunucu rastgele bir portta,
// süreç içinde başlatılır.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'itdesk-test-'));
process.env.DB_PATH = path.join(tmpDir, 'test.sqlite');
process.env.UPLOAD_DIR = path.join(tmpDir, 'uploads');
process.env.JWT_SECRET = 'sadece-otomatik-testler-icin-gecici-anahtar';

const app = require('../src/app');
const db = require('../src/db');
const { errorHandler } = require('../src/middleware');
const { STATUS_LABELS } = require('../src/constants');

const ACCOUNTS = {
  admin: ['admin@sirket.com', 'Admin123!'],
  it1: ['ahmet.yilmaz@sirket.com', 'Personel123!'],
  it2: ['elif.demir@sirket.com', 'Personel123!'],
  emp1: ['mehmet.kaya@sirket.com', 'Calisan123!'],
  emp2: ['ayse.sahin@sirket.com', 'Calisan123!'],
};

// 1x1 piksellik geçerli bir PNG
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

let server;
let base;
const tok = {}; // rol/anahtar -> JWT
const me = {}; // rol/anahtar -> kullanıcı kaydı
let cat = {}; // kategori adı -> id
let dept = {}; // departman adı -> id

async function call(method, url, { token, json, raw, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let body;
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (raw !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = raw;
  } else if (form) {
    body = form;
  }
  const res = await fetch(base + url, { method, headers, body });
  const bytes = Buffer.from(await res.arrayBuffer());
  let data = null;
  try {
    data = bytes.length ? JSON.parse(bytes.toString('utf8')) : null;
  } catch {
    data = null;
  }
  return { status: res.status, data, bytes, headers: res.headers };
}

async function createTicket(role, extra = {}) {
  const r = await call('POST', '/api/tickets', {
    token: tok[role],
    json: { title: 'Test talebi', description: 'Test açıklaması', category_id: cat['Donanım'], ...extra },
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return r.data.ticket;
}

const take = (role, id) => call('PUT', `/api/tickets/${id}/take`, { token: tok[role] });
const setStatus = (role, id, status) => call('PUT', `/api/tickets/${id}/status`, { token: tok[role], json: { status } });
const getTicket = async (role, id) => (await call('GET', `/api/tickets/${id}`, { token: tok[role] })).data.ticket;
const getHistory = async (id) => (await call('GET', `/api/tickets/${id}/history`, { token: tok.it1 })).data.history;
const getNotifications = async (role) => (await call('GET', '/api/notifications', { token: tok[role] })).data;
const addComment = (role, id, message, extra = {}) =>
  call('POST', `/api/tickets/${id}/comments`, { token: tok[role], json: { message, ...extra } });

function uploadForm(name, { type = 'image/png', bytes = PNG, commentId } = {}) {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type }), name);
  if (commentId !== undefined) form.append('comment_id', String(commentId));
  return form;
}
const upload = (role, ticketId, name, opts) =>
  call('POST', `/api/tickets/${ticketId}/attachments`, { token: tok[role], form: uploadForm(name, opts) });
const download = (role, ticketId, attachmentId) =>
  call('GET', `/api/tickets/${ticketId}/attachments/${attachmentId}/download`, { token: tok[role] });

// Ticket'ı "Çözüldü" durumuna getirir (it1 üzerine alır → İşlemde → Çözüldü)
async function resolvedTicket(extra) {
  const t = await createTicket('emp1', extra);
  assert.equal((await take('it1', t.id)).status, 200);
  assert.equal((await setStatus('it1', t.id, 'in_progress')).status, 200);
  assert.equal((await setStatus('it1', t.id, 'resolved')).status, 200);
  return t;
}

describe('İT Destek API', () => {
  before(async () => {
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    base = `http://127.0.0.1:${server.address().port}`;

    for (const [key, [email, password]] of Object.entries(ACCOUNTS)) {
      const r = await call('POST', '/api/auth/login', { json: { email, password } });
      assert.equal(r.status, 200, `${key} giriş yapamadı`);
      tok[key] = r.data.token;
      me[key] = r.data.user;
    }
    const cats = await call('GET', '/api/categories', { token: tok.admin });
    cat = Object.fromEntries(cats.data.categories.map((c) => [c.name, c.id]));
    const depts = await call('GET', '/api/departments', { token: tok.admin });
    dept = Object.fromEntries(depts.data.departments.map((d) => [d.name, d.id]));
  });

  after(() => {
    server.closeAllConnections?.();
    server.close();
    db.close();
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Windows'ta dosya kilidi olabilir; geçici klasör olduğu için önemli değil
    }
  });

  // -------------------------------------------------------------------------
  describe('Kimlik doğrulama ve yetkilendirme', () => {
    it('giriş başarılıdır; e-posta büyük/küçük harf ve boşluktan etkilenmez; şifre özeti dönmez', async () => {
      const r = await call('POST', '/api/auth/login', { json: { email: ' ADMIN@sirket.com ', password: 'Admin123!' } });
      assert.equal(r.status, 200);
      assert.ok(r.data.token);
      assert.equal(r.data.user.role, 'admin');
      assert.equal('password_hash' in r.data.user, false);
    });

    it('yanlış şifre 401, eksik alan 400 döner', async () => {
      assert.equal((await call('POST', '/api/auth/login', { json: { email: 'admin@sirket.com', password: 'yanlis' } })).status, 401);
      assert.equal((await call('POST', '/api/auth/login', { json: { email: 'admin@sirket.com' } })).status, 400);
    });

    it('token olmadan veya geçersiz token ile korumalı uç noktalar 401 döner', async () => {
      assert.equal((await call('GET', '/api/tickets')).status, 401);
      assert.equal((await call('GET', '/api/tickets', { token: 'bozuk.token.degeri' })).status, 401);
    });

    it('çalışan yönetici uç noktalarına erişemez (403)', async () => {
      assert.equal((await call('GET', '/api/users', { token: tok.emp1 })).status, 403);
      assert.equal((await call('GET', '/api/dashboard/admin', { token: tok.emp1 })).status, 403);
      assert.equal((await call('POST', '/api/categories', { token: tok.emp1, json: { name: 'Hack' } })).status, 403);
      assert.equal((await call('POST', '/api/departments', { token: tok.emp1, json: { name: 'Hack' } })).status, 403);
      assert.equal((await call('PUT', `/api/users/${me.emp2.id}/status`, { token: tok.emp1, json: { is_active: false } })).status, 403);
    });

    it('IT personeli yönetici uç noktalarına erişemez (403)', async () => {
      assert.equal((await call('GET', '/api/users', { token: tok.it1 })).status, 403);
      assert.equal((await call('GET', '/api/dashboard/admin', { token: tok.it1 })).status, 403);
      assert.equal((await call('POST', '/api/categories', { token: tok.it1, json: { name: 'Hack' } })).status, 403);
    });

    it('çalışan IT personeline ait işlemleri yapamaz (403)', async () => {
      const t = await createTicket('emp1');
      assert.equal((await take('emp1', t.id)).status, 403);
      assert.equal((await call('PUT', `/api/tickets/${t.id}/assign`, { token: tok.emp1, json: { assigned_to: me.it1.id } })).status, 403);
      assert.equal((await setStatus('emp1', t.id, 'in_progress')).status, 403);
      assert.equal((await call('PUT', `/api/tickets/${t.id}/priority`, { token: tok.emp1, json: { priority: 'critical' } })).status, 403);
      assert.equal((await call('GET', `/api/tickets/${t.id}/history`, { token: tok.emp1 })).status, 403);
    });

    it('sağlık kontrolü ve bilinmeyen uç nokta', async () => {
      assert.equal((await call('GET', '/api/health')).data.status, 'ok');
      assert.equal((await call('GET', '/api/yok-boyle-bir-yer', { token: tok.admin })).status, 404);
    });
  });

  // -------------------------------------------------------------------------
  describe('Ticket oluşturma ve erişim', () => {
    it('ticket oluşturur: numara biçimi, varsayılan öncelik Orta, durum Yeni, çalışanın departmanı', async () => {
      const t = await createTicket('emp1');
      assert.match(t.ticket_number, /^TCK-\d{4}-\d{6}$/);
      assert.equal(t.priority, 'medium');
      assert.equal(t.status, 'new');
      assert.equal(t.created_by, me.emp1.id);
      assert.equal(t.department_id, me.emp1.department_id);
      assert.equal(t.assigned_to, null);
      assert.equal(t.resolved_at, null);
      assert.equal(t.closed_at, null);
    });

    it('ticket numaraları ardışık artar', async () => {
      const a = await createTicket('emp1');
      const b = await createTicket('emp2');
      const seq = (n) => Number(n.split('-')[2]);
      assert.equal(seq(b.ticket_number), seq(a.ticket_number) + 1);
    });

    it('çalışan öncelik seçebilir; geçersiz öncelik Orta olur', async () => {
      assert.equal((await createTicket('emp1', { priority: 'high' })).priority, 'high');
      assert.equal((await createTicket('emp1', { priority: 'acil-acil' })).priority, 'medium');
    });

    it('zorunlu alanlar ve kategori doğrulanır; metin olmayan değerler 400 döner', async () => {
      const post = (json) => call('POST', '/api/tickets', { token: tok.emp1, json });
      const ok = { title: 'T', description: 'D', category_id: cat['Yazılım'] };
      assert.equal((await post({ ...ok, title: '   ' })).status, 400);
      assert.equal((await post({ ...ok, description: '' })).status, 400);
      assert.equal((await post({ title: 'T', description: 'D' })).status, 400);
      assert.equal((await post({ ...ok, category_id: 99999 })).status, 400);
      assert.equal((await post({ ...ok, title: 12345 })).status, 400);
      assert.equal((await post({ ...ok, description: { a: 1 } })).status, 400);
    });

    it('oluşturma işlemi ticket geçmişine yazılır ve IT ekibine bildirim gider', async () => {
      const t = await createTicket('emp1');
      const h = await getHistory(t.id);
      assert.ok(h.some((e) => e.field_name === 'created' && e.changed_by === me.emp1.id), 'created kaydı yok');
      const n = await getNotifications('it2');
      assert.ok(n.notifications.some((x) => x.ticket_id === t.id), 'IT personeline bildirim gitmedi');
    });

    it('çalışan yalnızca kendi ticketlarını görür, başkasınınkine 404 alır', async () => {
      const mine = await call('GET', '/api/tickets?pageSize=100', { token: tok.emp1 });
      assert.ok(mine.data.tickets.length > 0);
      assert.ok(mine.data.tickets.every((t) => t.created_by === me.emp1.id));
      const other = await createTicket('emp2');
      assert.equal((await call('GET', `/api/tickets/${other.id}`, { token: tok.emp1 })).status, 404);
    });

    it('IT personeli ve admin tüm ticketları görür', async () => {
      const t = await createTicket('emp2');
      for (const role of ['it1', 'it2', 'admin']) {
        const r = await call('GET', `/api/tickets/${t.id}`, { token: tok[role] });
        assert.equal(r.status, 200, role);
        assert.equal(r.data.ticket.created_by_name, me.emp2.full_name);
      }
    });
  });

  // -------------------------------------------------------------------------
  describe('Durum akışı ve tarih alanları', () => {
    let t;
    let resolvedAt;

    before(async () => {
      t = await createTicket('emp1');
    });

    it('IT personeli ticketı üzerine alır (Yeni → Atandı), tekrar alamaz', async () => {
      const r = await take('it1', t.id);
      assert.equal(r.status, 200);
      assert.equal(r.data.ticket.status, 'assigned');
      assert.equal(r.data.ticket.assigned_to, me.it1.id);
      assert.equal((await take('it2', t.id)).status, 409);
    });

    it('geçersiz durum geçişleri backend tarafından reddedilir (409)', async () => {
      assert.equal((await setStatus('it1', t.id, 'closed')).status, 409); // Atandı → Kapatıldı
      assert.equal((await setStatus('it1', t.id, 'new')).status, 409); // Atandı → Yeni
      assert.equal((await setStatus('it1', t.id, 'uydurma')).status, 409);
      assert.equal((await getTicket('it1', t.id)).status, 'assigned');
    });

    it('Atandı → İşlemde → Kullanıcıdan Yanıt Bekleniyor; çalışana bildirim gider', async () => {
      assert.equal((await setStatus('it1', t.id, 'in_progress')).status, 200);
      assert.equal((await setStatus('it1', t.id, 'waiting_user')).status, 200);
      const n = await getNotifications('emp1');
      assert.ok(n.notifications.some((x) => x.ticket_id === t.id && /yanıt bekleniyor/.test(x.message)));
    });

    it('yanıt beklenirken çalışan cevap yazarsa ticket otomatik "İşlemde"ye döner', async () => {
      const r = await addComment('emp1', t.id, 'Hata mesajı şuydu: ...');
      assert.equal(r.status, 201);
      assert.equal((await getTicket('emp1', t.id)).status, 'in_progress');

      const h = (await getHistory(t.id)).filter((e) => e.field_name === 'status').pop();
      assert.equal(h.old_value, STATUS_LABELS.waiting_user);
      assert.equal(h.new_value, STATUS_LABELS.in_progress);
      assert.equal(h.changed_by, me.emp1.id);

      const n = await getNotifications('it1');
      assert.ok(n.notifications.some((x) => x.ticket_id === t.id && /yorum/.test(x.message)));
    });

    it('Çözüldü: çözülme tarihi yazılır, kapanma tarihi boş kalır', async () => {
      const r = await setStatus('it1', t.id, 'resolved');
      assert.equal(r.status, 200);
      assert.ok(r.data.ticket.resolved_at, 'resolved_at boş');
      assert.equal(r.data.ticket.closed_at, null);
      resolvedAt = r.data.ticket.resolved_at;
    });

    it('personel Kapatıldı yaparsa çözülme tarihi korunur ve kapanma tarihi yazılır', async () => {
      const r = await setStatus('it1', t.id, 'closed');
      assert.equal(r.status, 200);
      assert.equal(r.data.ticket.resolved_at, resolvedAt, 'çözülme tarihi silinmemeli');
      assert.ok(r.data.ticket.closed_at, 'kapanma tarihi yazılmalı');
      const n = await getNotifications('emp1');
      assert.ok(n.notifications.some((x) => x.ticket_id === t.id && /kapatıldı/.test(x.message)));
    });

    it('kapatılmış ticket yeniden açılırsa çözülme ve kapanma tarihleri temizlenir', async () => {
      const r = await setStatus('it1', t.id, 'in_progress');
      assert.equal(r.status, 200);
      assert.equal(r.data.ticket.resolved_at, null);
      assert.equal(r.data.ticket.closed_at, null);
    });

    it('durum değişikliklerinin tamamı Türkçe etiketlerle geçmişe yazılır', async () => {
      const labels = Object.values(STATUS_LABELS);
      const entries = (await getHistory(t.id)).filter((e) => e.field_name === 'status');
      assert.ok(entries.length >= 6);
      for (const e of entries) {
        assert.ok(labels.includes(e.old_value) && labels.includes(e.new_value), `${e.old_value} → ${e.new_value}`);
      }
    });
  });

  // -------------------------------------------------------------------------
  describe('Çalışanın çözüm yanıtı', () => {
    it('"Sorunum çözüldü" ticketı kapatır; çözülme ve kapanma tarihi doludur', async () => {
      const t = await resolvedTicket();
      const r = await call('PUT', `/api/tickets/${t.id}/resolution-response`, { token: tok.emp1, json: { action: 'confirm' } });
      assert.equal(r.status, 200);
      assert.equal(r.data.ticket.status, 'closed');
      assert.ok(r.data.ticket.resolved_at);
      assert.ok(r.data.ticket.closed_at);
    });

    it('"Sorun devam ediyor" ticketı İşlemde yapar ve çözülme tarihini temizler', async () => {
      const t = await resolvedTicket();
      const r = await call('PUT', `/api/tickets/${t.id}/resolution-response`, { token: tok.emp1, json: { action: 'reopen' } });
      assert.equal(r.status, 200);
      assert.equal(r.data.ticket.status, 'in_progress');
      assert.equal(r.data.ticket.resolved_at, null);
      const n = await getNotifications('it1');
      assert.ok(n.notifications.some((x) => x.ticket_id === t.id && /yeniden açıldı/.test(x.message)));
    });

    it('çözülmemiş ticket için (409), geçersiz işlem (400), başka çalışan (404), personel (403)', async () => {
      const fresh = await createTicket('emp1');
      const respond = (role, id, action) => call('PUT', `/api/tickets/${id}/resolution-response`, { token: tok[role], json: { action } });
      assert.equal((await respond('emp1', fresh.id, 'confirm')).status, 409);

      const t = await resolvedTicket();
      assert.equal((await respond('emp1', t.id, 'baska')).status, 400);
      assert.equal((await respond('emp2', t.id, 'confirm')).status, 404);
      assert.equal((await respond('it1', t.id, 'confirm')).status, 403);
    });
  });

  // -------------------------------------------------------------------------
  describe('Öncelik, atama ve düzenleme', () => {
    it('personel önceliği değiştirir ve geçmişe yazılır; geçersiz öncelik 400', async () => {
      const t = await createTicket('emp1');
      const r = await call('PUT', `/api/tickets/${t.id}/priority`, { token: tok.it1, json: { priority: 'critical' } });
      assert.equal(r.status, 200);
      assert.equal(r.data.ticket.priority, 'critical');
      const h = (await getHistory(t.id)).find((e) => e.field_name === 'priority');
      assert.deepEqual([h.old_value, h.new_value], ['medium', 'critical']);
      assert.equal((await call('PUT', `/api/tickets/${t.id}/priority`, { token: tok.it1, json: { priority: 'acil' } })).status, 400);
    });

    it('aynı önceliği tekrar göndermek geçmişe anlamsız ("Yüksek → Yüksek") satır yazmaz', async () => {
      const t = await createTicket('emp1');
      const put = (priority) => call('PUT', `/api/tickets/${t.id}/priority`, { token: tok.it1, json: { priority } });
      const priorityRows = async () => (await getHistory(t.id)).filter((e) => e.field_name === 'priority').length;

      assert.equal((await put('medium')).status, 200); // zaten "Orta"
      assert.equal(await priorityRows(), 0);
      assert.equal((await put('high')).status, 200);
      assert.equal((await put('high')).status, 200);
      assert.equal(await priorityRows(), 1);
    });

    it('başka IT personeline atar; Yeni ticket "Atandı" olur ve personele bildirim gider', async () => {
      const t = await createTicket('emp1');
      const r = await call('PUT', `/api/tickets/${t.id}/assign`, { token: tok.it1, json: { assigned_to: me.it2.id } });
      assert.equal(r.status, 200);
      assert.equal(r.data.ticket.assigned_to, me.it2.id);
      assert.equal(r.data.ticket.status, 'assigned');
      const n = await getNotifications('it2');
      assert.ok(n.notifications.some((x) => x.ticket_id === t.id && /size atandı/.test(x.message)));
    });

    it('ticket zaten o kişideyse tekrar atamak geçmiş ve bildirim üretmez', async () => {
      const t = await createTicket('emp1');
      const assign = () => call('PUT', `/api/tickets/${t.id}/assign`, { token: tok.it1, json: { assigned_to: me.it2.id } });
      const assignRows = async () => (await getHistory(t.id)).filter((e) => e.field_name === 'assigned_to').length;

      assert.equal((await assign()).status, 200);
      const notificationsBefore = (await getNotifications('it2')).notifications.length;

      const again = await assign();
      assert.equal(again.status, 200);
      assert.equal(again.data.ticket.assigned_to, me.it2.id);
      assert.equal(await assignRows(), 1);
      assert.equal((await getNotifications('it2')).notifications.length, notificationsBefore);
    });

    it('IT personeli olmayan birine veya eksik kimliğe atama yapılamaz (400)', async () => {
      const t = await createTicket('emp1');
      const assign = (assigned_to) => call('PUT', `/api/tickets/${t.id}/assign`, { token: tok.admin, json: { assigned_to } });
      assert.equal((await assign(me.emp2.id)).status, 400);
      assert.equal((await assign(undefined)).status, 400);
      assert.equal((await assign(99999)).status, 400);
    });

    it('admin ticketı atayabilir, durum ve önceliğini değiştirebilir', async () => {
      const t = await createTicket('emp1');
      assert.equal((await call('PUT', `/api/tickets/${t.id}/assign`, { token: tok.admin, json: { assigned_to: me.it1.id } })).status, 200);
      assert.equal((await setStatus('admin', t.id, 'in_progress')).status, 200);
      assert.equal((await call('PUT', `/api/tickets/${t.id}/priority`, { token: tok.admin, json: { priority: 'high' } })).status, 200);
    });

    it('çalışan kendi ticketını yalnızca "Yeni" iken düzenleyebilir', async () => {
      const t = await createTicket('emp1');
      const edit = (role, id, json) => call('PUT', `/api/tickets/${id}`, { token: tok[role], json });
      const r = await edit('emp1', t.id, { title: 'Yeni başlık', description: 'Yeni açıklama', category_id: cat['Yazılım'] });
      assert.equal(r.status, 200);
      assert.equal(r.data.ticket.title, 'Yeni başlık');
      assert.equal(r.data.ticket.category_id, cat['Yazılım']);

      assert.equal((await edit('emp2', t.id, { title: 'Ele geçirdim' })).status, 404);
      assert.equal((await take('it1', t.id)).status, 200);
      assert.equal((await edit('emp1', t.id, { title: 'Geç kaldın' })).status, 403);
    });

    it('admin her durumda düzenleyebilir; düzenlemeler ticket geçmişine yazılır', async () => {
      const t = await createTicket('emp1');
      assert.equal((await take('it1', t.id)).status, 200);
      const r = await call('PUT', `/api/tickets/${t.id}`, {
        token: tok.admin,
        json: { title: 'Düzeltilmiş başlık', description: 'Düzeltilmiş açıklama', category_id: cat['Yazıcı'] },
      });
      assert.equal(r.status, 200);

      const h = await getHistory(t.id);
      const byField = Object.fromEntries(h.map((e) => [e.field_name, e]));
      assert.equal(byField.title.old_value, 'Test talebi');
      assert.equal(byField.title.new_value, 'Düzeltilmiş başlık');
      assert.equal(byField.category.old_value, 'Donanım');
      assert.equal(byField.category.new_value, 'Yazıcı');
      assert.ok(byField.description, 'açıklama değişikliği geçmişte yok');
      assert.equal(byField.title.changed_by, me.admin.id);
    });

    it('olmayan ticket için geçmiş 404 döner', async () => {
      assert.equal((await call('GET', '/api/tickets/999999/history', { token: tok.it1 })).status, 404);
    });
  });

  // -------------------------------------------------------------------------
  describe('Yorumlar ve dahili notlar', () => {
    let t;

    before(async () => {
      t = await createTicket('emp1');
      assert.equal((await take('it1', t.id)).status, 200);
    });

    it('boş veya metin olmayan yorum 400 döner', async () => {
      assert.equal((await addComment('emp1', t.id, '   ')).status, 400);
      assert.equal((await addComment('emp1', t.id, 12345)).status, 400);
    });

    it('çalışan ve personel yorum yazar; karşı tarafa bildirim gider', async () => {
      assert.equal((await addComment('emp1', t.id, 'Merhaba, hâlâ açılmıyor')).status, 201);
      assert.equal((await addComment('it1', t.id, 'Bakıyorum')).status, 201);
      const forIt = (await getNotifications('it1')).notifications;
      const forEmp = (await getNotifications('emp1')).notifications;
      assert.ok(forIt.some((x) => x.ticket_id === t.id && /yorum/.test(x.message)));
      assert.ok(forEmp.some((x) => x.ticket_id === t.id && /yanıt verildi/.test(x.message)));
    });

    it('personel dahili not ekler; çalışan göremez, personel görür', async () => {
      const r = await addComment('it1', t.id, 'Dahili: garanti kapsamında', { is_internal: true });
      assert.equal(r.status, 201);
      assert.equal(r.data.comment.is_internal, 1);

      const employeeView = (await call('GET', `/api/tickets/${t.id}/comments`, { token: tok.emp1 })).data.comments;
      assert.ok(employeeView.length >= 2);
      assert.ok(employeeView.every((c) => c.is_internal === 0));
      assert.ok(!employeeView.some((c) => /garanti/.test(c.message)));

      for (const role of ['it1', 'it2', 'admin']) {
        const view = (await call('GET', `/api/tickets/${t.id}/comments`, { token: tok[role] })).data.comments;
        assert.ok(view.some((c) => /garanti/.test(c.message)), role);
      }
    });

    it('çalışan yorumunu dahili not olarak işaretleyemez', async () => {
      const r = await addComment('emp1', t.id, 'Gizli olsun', { is_internal: true });
      assert.equal(r.status, 201);
      assert.equal(r.data.comment.is_internal, 0);
    });

    it('dahili not çalışana bildirim göndermez', async () => {
      const before = (await getNotifications('emp1')).notifications.length;
      await addComment('it1', t.id, 'Sadece IT görsün', { is_internal: true });
      assert.equal((await getNotifications('emp1')).notifications.length, before);
    });

    it('başka çalışan yorum okuyamaz veya yazamaz (404)', async () => {
      assert.equal((await call('GET', `/api/tickets/${t.id}/comments`, { token: tok.emp2 })).status, 404);
      assert.equal((await addComment('emp2', t.id, 'Merhaba')).status, 404);
    });

    it('atanmamış ticketa çalışan yorum yazarsa IT ekibine bildirim gider', async () => {
      const fresh = await createTicket('emp2');
      assert.equal((await addComment('emp2', fresh.id, 'Acil, yardım lazım')).status, 201);
      const n = (await getNotifications('it2')).notifications;
      assert.ok(n.some((x) => x.ticket_id === fresh.id && /yeni yorum/.test(x.message)));
    });
  });

  // -------------------------------------------------------------------------
  describe('Dosya ekleri', () => {
    let t;
    const uploadsCount = () => fs.readdirSync(process.env.UPLOAD_DIR).length;

    before(async () => {
      t = await createTicket('emp1');
      assert.equal((await take('it1', t.id)).status, 200);
    });

    it('Türkçe karakterli dosya adı bozulmadan saklanır; sahibi içeriği aynen indirir', async () => {
      const name = 'Ekran görüntüsü 2026-12-14 şğüöçı.png';
      const r = await upload('emp1', t.id, name);
      assert.equal(r.status, 201, JSON.stringify(r.data));
      assert.equal(r.data.attachment.file_name, name);

      const d = await download('emp1', t.id, r.data.attachment.id);
      assert.equal(d.status, 200);
      assert.ok(d.bytes.equals(PNG), 'indirilen içerik farklı');
      assert.match(decodeURIComponent(d.headers.get('content-disposition')), /Ekran görüntüsü 2026-12-14 şğüöçı\.png/);

      const list = (await call('GET', `/api/tickets/${t.id}/attachments`, { token: tok.it1 })).data.attachments;
      assert.ok(list.some((a) => a.file_name === name));
    });

    it('başka çalışan indiremez (404); personel indirebilir', async () => {
      const r = await upload('emp1', t.id, 'rapor.png');
      assert.equal((await download('emp2', t.id, r.data.attachment.id)).status, 404);
      assert.equal((await download('it2', t.id, r.data.attachment.id)).status, 200);
    });

    it('desteklenmeyen dosya türü ve dosyasız istek 400 döner', async () => {
      const exe = await upload('emp1', t.id, 'virus.exe', { type: 'application/x-msdownload' });
      assert.equal(exe.status, 400);
      assert.match(exe.data.error, /Desteklenmeyen/);
      assert.equal((await call('POST', `/api/tickets/${t.id}/attachments`, { token: tok.emp1, form: new FormData() })).status, 400);
    });

    it('10 MB üstü dosya Türkçe hata mesajıyla reddedilir ve diske yazılmaz', async () => {
      const before = uploadsCount();
      const big = await upload('emp1', t.id, 'buyuk.pdf', { type: 'application/pdf', bytes: Buffer.alloc(11 * 1024 * 1024) });
      assert.equal(big.status, 400);
      assert.match(big.data.error, /10 MB/);
      assert.equal(uploadsCount(), before);
    });

    it('yorum eki: başka ticketın veya olmayan bir yorum kimliği 400 döner, diskte artık dosya kalmaz', async () => {
      const other = await createTicket('emp1');
      const c = await addComment('emp1', other.id, 'Başka ticketın yorumu');
      const before = uploadsCount();
      assert.equal((await upload('emp1', t.id, 'a.png', { commentId: c.data.comment.id })).status, 400);
      assert.equal((await upload('emp1', t.id, 'b.png', { commentId: 999999 })).status, 400);
      assert.equal(uploadsCount(), before);
    });

    it('yorum eki yorumla birlikte listelenir', async () => {
      const c = await addComment('emp1', t.id, 'Ekran görüntüsü ektedir');
      const up = await upload('emp1', t.id, 'yorum-eki.png', { commentId: c.data.comment.id });
      assert.equal(up.status, 201);
      const list = (await call('GET', `/api/tickets/${t.id}/comments`, { token: tok.it1 })).data.comments;
      const found = list.find((x) => x.id === c.data.comment.id);
      assert.equal(found.attachments.length, 1);
      assert.equal(found.attachments[0].file_name, 'yorum-eki.png');
      // yorum eki, ticket'ın genel dosya listesinde tekrarlanmaz
      const general = (await call('GET', `/api/tickets/${t.id}/attachments`, { token: tok.it1 })).data.attachments;
      assert.ok(!general.some((a) => a.file_name === 'yorum-eki.png'));
    });

    it('dahili nota bağlı dosya çalışana kapalıdır, personele açıktır', async () => {
      const note = await addComment('it1', t.id, 'Dahili ek', { is_internal: true });
      const up = await upload('it1', t.id, 'dahili.png', { commentId: note.data.comment.id });
      assert.equal(up.status, 201);
      const id = up.data.attachment.id;

      assert.equal((await download('emp1', t.id, id)).status, 404, 'çalışan dahili ekin kendisini indirememeli');
      assert.equal((await download('it2', t.id, id)).status, 200);
      assert.equal((await download('admin', t.id, id)).status, 200);

      // çalışan dahili bir yorum kimliğini tahmin ederek ek yükleyemez
      assert.equal((await upload('emp1', t.id, 'sizma.png', { commentId: note.data.comment.id })).status, 400);
    });
  });

  // -------------------------------------------------------------------------
  describe('Kullanıcı yönetimi (Admin)', () => {
    let u;
    const create = (json) => call('POST', '/api/users', { token: tok.admin, json });

    it('kullanıcı ekler; e-posta küçük harfe çevrilir, şifre özeti dönmez', async () => {
      const r = await create({
        full_name: 'Test Kullanıcı', email: 'Test.Kullanici@Sirket.com', password: 'Gizli123!',
        role: 'employee', department_id: dept['Satış'], phone: '0555 000 00 00',
      });
      assert.equal(r.status, 201, JSON.stringify(r.data));
      u = r.data.user;
      assert.equal(u.email, 'test.kullanici@sirket.com');
      assert.equal(u.is_active, 1);
      assert.equal('password_hash' in u, false);
    });

    it('doğrulamalar: yinelenen e-posta 409; geçersiz rol, kısa/metin olmayan şifre, geçersiz e-posta 400', async () => {
      const base = { full_name: 'X', email: 'baska@sirket.com', password: 'Gizli123!', role: 'employee' };
      assert.equal((await create({ ...base, email: 'TEST.KULLANICI@sirket.com' })).status, 409);
      assert.equal((await create({ ...base, role: 'patron' })).status, 400);
      assert.equal((await create({ ...base, password: '123' })).status, 400);
      assert.equal((await create({ ...base, password: 1234567 })).status, 400);
      assert.equal((await create({ ...base, email: 'bu-bir-eposta-degil' })).status, 400);
      assert.equal((await create({ ...base, full_name: '' })).status, 400);
    });

    it('yeni kullanıcı giriş yapabilir; rolü değiştirilince IT personeli listesinde görünür', async () => {
      const login = await call('POST', '/api/auth/login', { json: { email: 'test.kullanici@sirket.com', password: 'Gizli123!' } });
      assert.equal(login.status, 200);

      const r = await call('PUT', `/api/users/${u.id}`, { token: tok.admin, json: { role: 'it_staff', department_id: dept['Bilgi Teknolojileri'] } });
      assert.equal(r.status, 200);
      assert.equal(r.data.user.role, 'it_staff');
      const staff = (await call('GET', '/api/users/it-staff', { token: tok.it1 })).data.users;
      assert.ok(staff.some((s) => s.id === u.id));
    });

    it('rol/departman/arama filtreleri çalışır', async () => {
      const byRole = (await call('GET', '/api/users?role=it_staff', { token: tok.admin })).data.users;
      assert.ok(byRole.length >= 3 && byRole.every((x) => x.role === 'it_staff'));
      const bySearch = (await call('GET', '/api/users?search=test.kullanici', { token: tok.admin })).data.users;
      assert.equal(bySearch.length, 1);
      const byDept = (await call('GET', `/api/users?department_id=${dept['Satış']}`, { token: tok.admin })).data.users;
      assert.ok(byDept.every((x) => x.department_id === dept['Satış']));
    });

    it('admin kendi rolünü düşüremez ve kendini pasifleştiremez (400)', async () => {
      assert.equal((await call('PUT', `/api/users/${me.admin.id}`, { token: tok.admin, json: { role: 'employee' } })).status, 400);
      assert.equal((await call('PUT', `/api/users/${me.admin.id}/status`, { token: tok.admin, json: { is_active: false } })).status, 400);
    });

    it('pasifleştirilen kullanıcı giriş yapamaz ve mevcut oturumu hemen geçersiz olur', async () => {
      const login = await call('POST', '/api/auth/login', { json: { email: 'test.kullanici@sirket.com', password: 'Gizli123!' } });
      const token = login.data.token;
      assert.equal((await call('GET', '/api/auth/me', { token })).status, 200);

      assert.equal((await call('PUT', `/api/users/${u.id}/status`, { token: tok.admin, json: { is_active: false } })).status, 200);
      assert.equal((await call('GET', '/api/auth/me', { token })).status, 401);
      assert.equal((await call('POST', '/api/auth/login', { json: { email: 'test.kullanici@sirket.com', password: 'Gizli123!' } })).status, 403);
      const staff = (await call('GET', '/api/users/it-staff', { token: tok.it1 })).data.users;
      assert.ok(!staff.some((s) => s.id === u.id), 'pasif kullanıcı atama listesinde olmamalı');

      assert.equal((await call('PUT', `/api/users/${u.id}/status`, { token: tok.admin, json: { is_active: true } })).status, 200);
      assert.equal((await call('POST', '/api/auth/login', { json: { email: 'test.kullanici@sirket.com', password: 'Gizli123!' } })).status, 200);
    });

    it('admin şifre sıfırlar; eski şifre geçersiz, yeni şifre geçerli olur', async () => {
      assert.equal((await call('PUT', `/api/users/${u.id}/reset-password`, { token: tok.admin, json: { newPassword: '123' } })).status, 400);
      assert.equal((await call('PUT', `/api/users/${u.id}/reset-password`, { token: tok.admin, json: { newPassword: 'YeniSifre456' } })).status, 200);
      assert.equal((await call('POST', '/api/auth/login', { json: { email: 'test.kullanici@sirket.com', password: 'Gizli123!' } })).status, 401);
      assert.equal((await call('POST', '/api/auth/login', { json: { email: 'test.kullanici@sirket.com', password: 'YeniSifre456' } })).status, 200);
    });

    it('olmayan kullanıcı için 404 döner', async () => {
      assert.equal((await call('PUT', '/api/users/999999', { token: tok.admin, json: { full_name: 'Hayalet' } })).status, 404);
      assert.equal((await call('PUT', '/api/users/999999/status', { token: tok.admin, json: { is_active: false } })).status, 404);
    });
  });

  // -------------------------------------------------------------------------
  describe('Profil', () => {
    let token;

    before(async () => {
      const r = await call('POST', '/api/users', {
        token: tok.admin,
        json: { full_name: 'Profil Deneme', email: 'profil.deneme@sirket.com', password: 'Gizli123!', role: 'employee' },
      });
      assert.equal(r.status, 201);
      token = (await call('POST', '/api/auth/login', { json: { email: 'profil.deneme@sirket.com', password: 'Gizli123!' } })).data.token;
    });

    it('kullanıcı ad, telefon ve e-postasını güncelleyebilir', async () => {
      const r = await call('PUT', '/api/auth/profile', { token, json: { full_name: ' Profil Güncel ', phone: '0555 111 22 33', email: 'Profil.Yeni@Sirket.com' } });
      assert.equal(r.status, 200);
      assert.equal(r.data.user.full_name, 'Profil Güncel');
      assert.equal(r.data.user.phone, '0555 111 22 33');
      assert.equal(r.data.user.email, 'profil.yeni@sirket.com');
      assert.equal((await call('GET', '/api/auth/me', { token })).data.user.full_name, 'Profil Güncel');
    });

    it('profil doğrulamaları: boş ad 400, geçersiz e-posta 400, başkasının e-postası 409', async () => {
      const put = (json) => call('PUT', '/api/auth/profile', { token, json });
      assert.equal((await put({ full_name: '  ' })).status, 400);
      assert.equal((await put({ full_name: 'A', email: 'eposta-degil' })).status, 400);
      assert.equal((await put({ full_name: 'A', email: 'admin@sirket.com' })).status, 409);
    });

    it('şifre değiştirir: yanlış mevcut şifre 401, kısa şifre 400, başarılıysa eski şifre geçersiz olur', async () => {
      const change = (json) => call('PUT', '/api/auth/password', { token, json });
      assert.equal((await change({ currentPassword: 'yanlis', newPassword: 'YeniSifre789' })).status, 401);
      assert.equal((await change({ currentPassword: 'Gizli123!', newPassword: '123' })).status, 400);
      assert.equal((await change({ currentPassword: 'Gizli123!', newPassword: 'YeniSifre789' })).status, 200);
      assert.equal((await call('POST', '/api/auth/login', { json: { email: 'profil.yeni@sirket.com', password: 'Gizli123!' } })).status, 401);
      assert.equal((await call('POST', '/api/auth/login', { json: { email: 'profil.yeni@sirket.com', password: 'YeniSifre789' } })).status, 200);
    });
  });

  // -------------------------------------------------------------------------
  describe('Departman ve kategori yönetimi', () => {
    it('departman ekler ve yeniden adlandırır; yinelenen ad (ekleme ve yeniden adlandırma) 409 döner', async () => {
      const add = (name) => call('POST', '/api/departments', { token: tok.admin, json: { name } });
      const a = await add('Ar-Ge');
      assert.equal(a.status, 201);
      assert.equal((await add('Ar-Ge')).status, 409);
      const b = await add('Hukuk');
      assert.equal((await call('PUT', `/api/departments/${b.data.department.id}`, { token: tok.admin, json: { name: 'Ar-Ge' } })).status, 409);
      const ok = await call('PUT', `/api/departments/${b.data.department.id}`, { token: tok.admin, json: { name: 'Hukuk Müşavirliği' } });
      assert.equal(ok.status, 200);
      assert.equal(ok.data.department.name, 'Hukuk Müşavirliği');
    });

    it('departman: boş/metin olmayan ad 400; kullanımdaki silinemez (409), boş olan silinir', async () => {
      const post = (name) => call('POST', '/api/departments', { token: tok.admin, json: { name } });
      assert.equal((await post('   ')).status, 400);
      assert.equal((await post(42)).status, 400);
      assert.equal((await call('DELETE', `/api/departments/${dept['Satış']}`, { token: tok.admin })).status, 409);
      const tmp = await post('Geçici Departman');
      assert.equal((await call('DELETE', `/api/departments/${tmp.data.department.id}`, { token: tok.admin })).status, 200);
      assert.equal((await call('DELETE', '/api/departments/999999', { token: tok.admin })).status, 404);
    });

    it('kategori ekler ve yeniden adlandırır; yinelenen ad (ekleme ve yeniden adlandırma) 409 döner', async () => {
      const add = (name) => call('POST', '/api/categories', { token: tok.admin, json: { name } });
      assert.equal((await add('Güvenlik')).status, 201);
      assert.equal((await add('Güvenlik')).status, 409);
      assert.equal((await add('')).status, 400);
      assert.equal((await add(7)).status, 400);
      const b = await add('Telefon');
      assert.equal((await call('PUT', `/api/categories/${b.data.category.id}`, { token: tok.admin, json: { name: 'Güvenlik' } })).status, 409);
      const ok = await call('PUT', `/api/categories/${b.data.category.id}`, { token: tok.admin, json: { name: 'Telefon / Santral' } });
      assert.equal(ok.status, 200);
      assert.equal(ok.data.category.name, 'Telefon / Santral');
    });

    it('pasif kategori çalışana görünmez ve seçilemez; IT personeli ?all=1 ile görür', async () => {
      const c = (await call('POST', '/api/categories', { token: tok.admin, json: { name: 'Pasif Deneme' } })).data.category;
      assert.equal((await call('PUT', `/api/categories/${c.id}`, { token: tok.admin, json: { is_active: false } })).status, 200);

      const forEmployee = (await call('GET', '/api/categories?all=1', { token: tok.emp1 })).data.categories;
      assert.ok(!forEmployee.some((x) => x.id === c.id));
      const forStaff = (await call('GET', '/api/categories?all=1', { token: tok.it1 })).data.categories;
      assert.ok(forStaff.some((x) => x.id === c.id));

      const r = await call('POST', '/api/tickets', { token: tok.emp1, json: { title: 'T', description: 'D', category_id: c.id } });
      assert.equal(r.status, 400);
    });

    it('kullanımdaki kategori silinmek yerine pasifleştirilir; boş olan silinir', async () => {
      const inUse = await call('DELETE', `/api/categories/${cat['Donanım']}`, { token: tok.admin });
      assert.equal(inUse.status, 200);
      assert.match(inUse.data.message, /pasifleştirildi/);
      assert.equal((await call('PUT', `/api/categories/${cat['Donanım']}`, { token: tok.admin, json: { is_active: true } })).status, 200);

      const tmp = (await call('POST', '/api/categories', { token: tok.admin, json: { name: 'Silinecek' } })).data.category;
      const del = await call('DELETE', `/api/categories/${tmp.id}`, { token: tok.admin });
      assert.equal(del.status, 200);
      assert.match(del.data.message, /silindi/);
    });
  });

  // -------------------------------------------------------------------------
  describe('Dashboard, iş yükü ve bildirimler', () => {
    it('admin dashboard: 6 durum, 4 öncelik, toplam durum toplamına eşit, ortalama çözüm süresi', async () => {
      await resolvedTicket();
      const d = (await call('GET', '/api/dashboard/admin', { token: tok.admin })).data;
      assert.deepEqual(d.byStatus.map((s) => s.label), Object.values(STATUS_LABELS));
      assert.deepEqual(d.byPriority.map((p) => p.label), ['Düşük', 'Orta', 'Yüksek', 'Kritik']);
      assert.equal(d.total, d.byStatus.reduce((sum, s) => sum + s.count, 0));
      assert.equal(d.total, d.openCount + d.closedCount);
      assert.equal(typeof d.avgResolutionHours, 'number');
      assert.ok(d.itWorkload.length >= 2);
      assert.ok(d.recentTickets.length > 0 && d.recentTickets.length <= 8);
    });

    it('iş yükü: personel yalnızca kendisine atanan, kapatılmamış ticketları görür; çalışan erişemez', async () => {
      const t = await createTicket('emp1', { priority: 'critical' });
      assert.equal((await take('it2', t.id)).status, 200);
      const w = (await call('GET', '/api/dashboard/my-workload', { token: tok.it2 })).data;
      assert.ok(w.tickets.every((x) => x.assigned_to === me.it2.id && x.status !== 'closed'));
      assert.ok(w.tickets.some((x) => x.id === t.id));
      assert.equal(w.tickets[0].priority, 'critical', 'en yüksek öncelik başta olmalı');
      assert.equal(w.byStatus.length, 6);
      assert.equal((await call('GET', '/api/dashboard/my-workload', { token: tok.emp1 })).status, 403);
    });

    it('bildirimler tek tek ve toplu okundu işaretlenir; başkasının bildirimi etkilenmez', async () => {
      await createTicket('emp1'); // IT ekibine yeni bildirim üretir
      const before = await getNotifications('it1');
      assert.ok(before.unreadCount > 0);

      const first = before.notifications.find((n) => !n.is_read);
      await call('PUT', `/api/notifications/${first.id}/read`, { token: tok.it1 });
      assert.equal((await getNotifications('it1')).unreadCount, before.unreadCount - 1);

      // başka kullanıcı bu bildirimi okundu yapamaz
      const it2Unread = (await getNotifications('it2')).unreadCount;
      await call('PUT', `/api/notifications/${first.id}/read`, { token: tok.it2 });
      assert.equal((await getNotifications('it2')).unreadCount, it2Unread);

      await call('PUT', '/api/notifications/read-all', { token: tok.it1 });
      assert.equal((await getNotifications('it1')).unreadCount, 0);
    });
  });

  // -------------------------------------------------------------------------
  describe('Listeleme, filtre ve sayfalama', () => {
    const list = async (role, qs) => (await call('GET', `/api/tickets?${qs}`, { token: tok[role] })).data;

    it('durum, öncelik ve kategori filtreleri', async () => {
      const t = await createTicket('emp1', { priority: 'low', category_id: cat['Yazıcı'] });
      assert.ok((await list('it1', 'status=new&pageSize=100')).tickets.every((x) => x.status === 'new'));
      assert.ok((await list('it1', 'priority=low&pageSize=100')).tickets.some((x) => x.id === t.id));
      const byCat = await list('it1', `category_id=${cat['Yazıcı']}&pageSize=100`);
      assert.ok(byCat.tickets.length > 0 && byCat.tickets.every((x) => x.category_id === cat['Yazıcı']));
    });

    it('ticket numarası, başlık ve açıklama ile arama', async () => {
      const t = await createTicket('emp1', { title: 'Benzersiz-Kelime-Zeytin', description: 'Açıklamada gizli-kelime-mandalina geçiyor' });
      assert.equal((await list('it1', `search=${t.ticket_number}`)).tickets[0].id, t.id);
      assert.equal((await list('it1', 'search=Zeytin')).total, 1);
      assert.equal((await list('it1', 'search=mandalina')).total, 1);
      assert.equal((await list('emp2', 'search=Zeytin')).total, 0, 'çalışan başkasının ticketını arayarak bulamaz');
    });

    it('kapsam: atanmamış ve bana atananlar; personel filtresi', async () => {
      const t = await createTicket('emp1');
      assert.ok((await list('it1', 'scope=unassigned&pageSize=100')).tickets.some((x) => x.id === t.id));
      await take('it1', t.id);
      const mine = await list('it1', 'scope=mine&pageSize=100');
      assert.ok(mine.tickets.some((x) => x.id === t.id) && mine.tickets.every((x) => x.assigned_to === me.it1.id));
      assert.ok(!(await list('it1', 'scope=unassigned&pageSize=100')).tickets.some((x) => x.id === t.id));
      assert.ok((await list('admin', `assigned_to=${me.it1.id}&pageSize=100`)).tickets.every((x) => x.assigned_to === me.it1.id));
    });

    it('sayfalama: sayfa boyutu ve toplam sayı', async () => {
      const p1 = await list('admin', 'page=1&pageSize=2');
      const p2 = await list('admin', 'page=2&pageSize=2');
      assert.equal(p1.tickets.length, 2);
      assert.ok(p1.total > 2);
      assert.equal(p1.pageSize, 2);
      assert.notEqual(p1.tickets[0].id, p2.tickets[0].id);
    });
  });

  // -------------------------------------------------------------------------
  describe('Hata yönetimi', () => {
    it('bozuk JSON gövdesi 400 ve Türkçe mesaj döner (ayrıştırıcı ayrıntısı sızmaz)', async () => {
      const r = await call('POST', '/api/auth/login', { raw: '{"email": ' });
      assert.equal(r.status, 400);
      assert.match(r.data.error, /JSON/);
      assert.doesNotMatch(r.data.error, /Unexpected|position/i);
    });

    it('beklenmeyen hatalarda iç ayrıntı istemciye sızdırılmaz', () => {
      let sent;
      const res = {
        statusCode: 0,
        status(code) { this.statusCode = code; return this; },
        json(body) { sent = body; return this; },
      };
      const original = console.error;
      console.error = () => {};
      try {
        errorHandler(new Error('SQLITE_CONSTRAINT: gizli tablo ayrıntısı'), {}, res, () => {});
      } finally {
        console.error = original;
      }
      assert.equal(res.statusCode, 500);
      assert.equal(sent.error, 'Sunucu hatası oluştu.');
    });
  });

  // -------------------------------------------------------------------------
  describe('Örnek (seed) veriler', () => {
    it('başlangıç kategorileri, kullanıcılar ve örnek ticketlar yüklenir', () => {
      assert.deepEqual(
        ['Donanım', 'Yazılım', 'Ağ / İnternet', 'E-posta', 'Hesap / Şifre', 'Yazıcı', 'Diğer'].filter((n) => !(n in cat)),
        []
      );
      assert.equal(db.prepare('SELECT COUNT(*) AS c FROM users').get().c >= 5, true);
      const rows = db.prepare('SELECT ticket_number FROM tickets ORDER BY id LIMIT 5').all();
      const year = new Date().getFullYear();
      assert.deepEqual(rows.map((r) => r.ticket_number), [1, 2, 3, 4, 5].map((n) => `TCK-${year}-${String(n).padStart(6, '0')}`));
    });

    it('örnek ticketların geçmişi Türkçe durum adları kullanır ve oluşturma kaydı içerir', () => {
      const labels = Object.values(STATUS_LABELS);
      const statusRows = db.prepare("SELECT old_value, new_value FROM ticket_history WHERE ticket_id <= 5 AND field_name = 'status'").all();
      assert.ok(statusRows.length >= 5);
      for (const r of statusRows) {
        assert.ok(labels.includes(r.old_value) && labels.includes(r.new_value), `${r.old_value} → ${r.new_value}`);
      }
      const created = db.prepare("SELECT COUNT(DISTINCT ticket_id) AS c FROM ticket_history WHERE ticket_id <= 5 AND field_name = 'created'").get().c;
      assert.equal(created, 5);
    });

    it('kapatılmış örnek ticketın çözülme ve kapanma tarihi vardır', () => {
      const closed = db.prepare("SELECT resolved_at, closed_at FROM tickets WHERE status = 'closed' AND id <= 5").all();
      assert.ok(closed.length >= 1);
      assert.ok(closed.every((r) => r.resolved_at && r.closed_at));
    });
  });
});
