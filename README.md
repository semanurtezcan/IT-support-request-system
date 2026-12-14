# İT Destek Merkezi

Şirket içi IT taleplerinin (donanım, yazılım, ağ, e-posta, yazıcı, hesap/şifre vb.) ticket
olarak bildirildiği, IT ekibi tarafından yönetildiği ve yöneticinin sistemi/istatistikleri
takip edebildiği tam kapsamlı bir web uygulaması.

> *English:* A role-based IT help desk / ticketing web app (React + Node.js/Express + SQLite)
> with Employee, IT Staff and Admin roles.

## Özellikler

**Roller:** Employee (Çalışan), IT Staff (IT Personeli), Admin — yetkilendirme hem frontend
(görünüm/route koruması) hem backend (her uç noktada rol kontrolü) tarafında uygulanır.

- **Çalışan:** giriş yapma, ticket oluşturma (opsiyonel dosya/ekran görüntüsü ile), kendi
  ticketlarını görme, ticket detayı ve durum takibi, yorum yazma, "Sorunum çözüldü" /
  "Sorun devam ediyor" onayı, bildirimler, profil düzenleme.
- **IT Personeli:** tüm ticketları görme/filtreleme/arama, ticketı üzerine alma, başka
  personele atama, durum ve öncelik değiştirme, yorum + dahili not ekleme (çalışan göremez),
  dosya ekleme, ticket geçmişi, kendi iş yükü görünümü.
- **Admin:** dashboard (durum/öncelik/kategori dağılımı, ortalama çözüm süresi, IT iş yükü),
  tüm ticketları yönetme, kullanıcı ekleme/düzenleme/pasifleştirme/şifre sıfırlama, rol
  yönetimi, departman ve kategori yönetimi.
- **Ticket sistemi:** otomatik ticket numarası (`TCK-YYYY-000001`), 6 durum (Yeni → Atandı →
  İşlemde ⇄ Kullanıcıdan Yanıt Bekleniyor → Çözüldü → Kapatıldı), 4 öncelik seviyesi
  (varsayılan: Orta), tüm durum geçişleri **backend'de** doğrulanır.

## Teknoloji Yığını

| Katman   | Teknoloji |
|----------|-----------|
| Backend  | Node.js (≥ 22.5), Express 5, SQLite (yerleşik `node:sqlite`), JWT, bcrypt, multer |
| Frontend | React 19, Vite 8, React Router, Tailwind CSS 4, Recharts, Lucide Icons |

Veritabanı için Node'un **yerleşik `node:sqlite` modülü** kullanıldı — ek bir veritabanı
sunucusu kurmanıza ya da native modül derlemenize gerek yok, tek dosyalık
`backend/itdesk.sqlite` ilk çalıştırmada otomatik oluşturulur.

## Proje Yapısı

```
IT-support-request-system/
├── backend/
│   ├── src/
│   │   ├── routes/        # auth, users, departments, categories, tickets, comments, attachments, notifications, dashboard
│   │   ├── app.js         # Express uygulaması ve rota bağlantıları
│   │   ├── db.js          # şema + otomatik seed
│   │   ├── constants.js   # durum/öncelik/rol tanımları ve durum geçiş kuralları
│   │   ├── middleware.js  # JWT doğrulama + rol kontrolü
│   │   ├── services.js    # bildirim/geçmiş/ticket sorgu yardımcıları
│   │   └── seed.js        # veritabanını sıfırlayıp örnek verileri yeniden yükler
│   ├── uploads/           # yüklenen dosyalar (kimlik doğrulamalı indirme)
│   ├── .env.example       # ortam değişkenleri şablonu
│   └── server.js
├── frontend/
│   └── src/
│       ├── pages/         # Login, TicketList, TicketDetail, NewTicket, Notifications, Profile, MyWorkload, Admin*
│       ├── components/    # Layout, Modal, Badges, ProtectedRoute, ErrorBoundary, ...
│       ├── context/       # AuthContext (JWT oturum yönetimi), ToastContext, ConfirmContext
│       └── services/      # api.js (axios + tüm uç nokta çağrıları)
└── README.md
```

## Kurulum ve Çalıştırma

**Ön koşullar:** [Node.js](https://nodejs.org) **22.5 veya üzeri** (`node -v` ile kontrol
edin; bu proje v22.22 ile geliştirildi) ve Git.

### 0) Projeyi indirin

```bash
git clone https://github.com/semanurtezcan/IT-support-request-system.git
cd IT-support-request-system
```

Backend ve frontend ayrı sunucular olarak çalışır, bu yüzden **iki ayrı terminal** gerekir.

### 1) Backend

```bash
cd backend
npm install
cp .env.example .env        # Windows cmd için: copy .env.example .env
npm run dev
```

`.env` dosyası gizli bilgi içerdiği için repoda yer almaz; `.env.example` şablon olarak
sağlanmıştır. Kullanmadan önce `JWT_SECRET` değerini uzun ve rastgele bir değerle
değiştirmeniz önerilir:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

API `http://localhost:5000` adresinde çalışır. İlk çalıştırmada veritabanı otomatik kurulur
ve aşağıdaki demo hesapları + 5 örnek ticket ile doldurulur.

### 2) Frontend

Yeni bir terminal açıp repo klasöründen:

```bash
cd frontend
npm install
npm run dev
```

Uygulama `http://localhost:5173` adresinde açılır. Vite, `/api` isteklerini otomatik olarak
backend'e yönlendirecek şekilde ayarlanmıştır (bkz. `frontend/vite.config.js`), bu yüzden
başka bir ayar yapmanıza gerek yoktur.

> Veritabanını sıfırlayıp örnek verileri yeniden yüklemek isterseniz: `cd backend && npm run seed`

## Demo Hesapları

Aşağıdaki hesaplar yalnızca demo amaçlı örnek verilerdir ve ilk çalıştırmada otomatik
oluşturulur. Giriş ekranında ayrıca gösterilmezler; gerçek bir ortamda kullanılmamalıdır.

| Rol           | E-posta                      | Şifre          |
|---------------|------------------------------|----------------|
| Admin         | admin@sirket.com             | Admin123!      |
| IT Personeli  | ahmet.yilmaz@sirket.com      | Personel123!   |
| IT Personeli  | elif.demir@sirket.com        | Personel123!   |
| Çalışan       | mehmet.kaya@sirket.com       | Calisan123!    |
| Çalışan       | ayse.sahin@sirket.com        | Calisan123!    |

## Veritabanı Şeması

Sekiz tablodan oluşan ilişkisel bir şema kullanılır (yabancı anahtarlar ve indeksler
`backend/src/db.js` içinde tanımlıdır):

- `users` — kullanıcılar; rol (`employee` / `it_staff` / `admin`), departman, aktif/pasif durumu
- `departments`, `categories` — Admin tarafından yönetilen listeler
- `tickets` — talepler (numara, başlık, açıklama, kategori, öncelik, durum, oluşturan, departman, atanan, tarihler)
- `comments` — yorumlar ve dahili notlar (`is_internal`)
- `attachments` — ticket ve yorumlara bağlı dosyalar
- `notifications` — kullanıcı bazlı bildirimler (okundu / okunmadı)
- `ticket_history` — durum, öncelik ve atama değişikliklerinin kaydı

## Ticket Durum Akışı

```
Yeni → Atandı → İşlemde ⇄ Kullanıcıdan Yanıt Bekleniyor → Çözüldü → Kapatıldı
```

IT Personeli ve Admin'in yapabileceği geçişler backend'de zorunlu olarak kontrol edilir:

| Mevcut durum                   | Geçilebilecek durumlar                                   |
|--------------------------------|----------------------------------------------------------|
| Yeni                           | Atandı, İşlemde                                          |
| Atandı                         | İşlemde, Kullanıcıdan Yanıt Bekleniyor, Çözüldü          |
| İşlemde                        | Kullanıcıdan Yanıt Bekleniyor, Çözüldü, Atandı           |
| Kullanıcıdan Yanıt Bekleniyor  | İşlemde, Çözüldü                                         |
| Çözüldü                        | İşlemde, Kapatıldı                                       |
| Kapatıldı                      | İşlemde (yeniden açma)                                   |

- Çözüldü durumunda çalışan **"sorun devam ediyor"** derse ticket otomatik **İşlemde**'ye
  döner; **"sorunum çözüldü"** derse **Kapatıldı**'ya geçer.
- Geçersiz bir durum geçişi denendiğinde backend isteği reddeder (örn. Yeni'den doğrudan
  Kapatıldı'ya geçilemez).
- Tüm durum/öncelik/atama değişiklikleri "Ticket Geçmişi" (IT Personeli/Admin görünümü)
  altında loglanır.

## API Özeti

Giriş (`/api/auth/login`) ve sağlık kontrolü (`/api/health`) dışındaki tüm uç noktalar
`Authorization: Bearer <token>` başlığı gerektirir. "Giriş yapmış" yazan yerlerde her rol
erişebilir; kapsam yine de role göre daraltılır (örn. çalışan yalnızca kendi ticketlarını görür).

| Metod | Yol | Yetki | Açıklama |
|-------|-----|-------|----------|
| POST | `/api/auth/login` | Herkes | E-posta + şifre ile giriş, JWT döner |
| GET | `/api/auth/me` | Giriş yapmış | Oturumdaki kullanıcı |
| PUT | `/api/auth/profile` | Giriş yapmış | Ad, e-posta, telefon güncelle |
| PUT | `/api/auth/password` | Giriş yapmış | Şifre değiştir |
| GET | `/api/tickets` | Giriş yapmış | Listele; filtreler: `status`, `priority`, `category_id`, `department_id`, `assigned_to`, `search`, `scope` (`mine` / `unassigned`), `page`, `pageSize` |
| POST | `/api/tickets` | Giriş yapmış | Ticket oluştur (öncelik varsayılan: Orta) |
| GET | `/api/tickets/:id` | Giriş yapmış | Ticket detayı |
| PUT | `/api/tickets/:id` | Çalışan (kendi ticketı, yalnızca "Yeni" durumda) / Admin | Başlık, açıklama, kategori düzenle |
| PUT | `/api/tickets/:id/take` | IT Personeli, Admin | Ticketı üzerine al (yalnızca "Yeni" durumda) |
| PUT | `/api/tickets/:id/assign` | IT Personeli, Admin | Başka bir IT personeline ata |
| PUT | `/api/tickets/:id/status` | IT Personeli, Admin | Durum değiştir (geçiş kuralları yukarıda) |
| PUT | `/api/tickets/:id/priority` | IT Personeli, Admin | Öncelik değiştir |
| PUT | `/api/tickets/:id/resolution-response` | Çalışan | `confirm` (sorunum çözüldü) / `reopen` (sorun devam ediyor) |
| GET | `/api/tickets/:id/history` | IT Personeli, Admin | Ticket geçmişi |
| GET | `/api/tickets/:id/comments` | Giriş yapmış | Yorumlar (dahili notları çalışan görmez) |
| POST | `/api/tickets/:id/comments` | Giriş yapmış | Yorum ekle (`is_internal` yalnızca IT Personeli/Admin için geçerli) |
| GET | `/api/tickets/:id/attachments` | Giriş yapmış | Ticket dosyaları |
| POST | `/api/tickets/:id/attachments` | Giriş yapmış | Dosya yükle (`multipart/form-data`, alan adı `file`, en fazla 10 MB, opsiyonel `comment_id`) |
| GET | `/api/tickets/:id/attachments/:attachmentId/download` | Giriş yapmış | Dosya indir |
| GET | `/api/notifications` | Giriş yapmış | Bildirimler ve okunmamış sayısı |
| PUT | `/api/notifications/:id/read` | Giriş yapmış | Bildirimi okundu işaretle |
| PUT | `/api/notifications/read-all` | Giriş yapmış | Tümünü okundu işaretle |
| GET | `/api/categories` | Giriş yapmış | Aktif kategoriler (`?all=1` ile pasifler de — yalnızca IT Personeli/Admin) |
| POST, PUT, DELETE | `/api/categories[/:id]` | Admin | Kategori yönetimi (kullanımdaki kategori silinmez, pasifleştirilir) |
| GET | `/api/departments` | Giriş yapmış | Departmanlar |
| POST, PUT, DELETE | `/api/departments[/:id]` | Admin | Departman yönetimi |
| GET | `/api/users/it-staff` | IT Personeli, Admin | Atama için aktif IT personeli ve açık ticket sayıları |
| GET | `/api/users` | Admin | Kullanıcı listesi (`role`, `department_id`, `is_active`, `search`) |
| POST | `/api/users` | Admin | Kullanıcı ekle |
| PUT | `/api/users/:id` | Admin | Kullanıcı bilgisi / rol düzenle |
| PUT | `/api/users/:id/status` | Admin | Kullanıcıyı aktif / pasif yap |
| PUT | `/api/users/:id/reset-password` | Admin | Şifre sıfırla |
| GET | `/api/dashboard/admin` | Admin | Genel istatistikler |
| GET | `/api/dashboard/my-workload` | IT Personeli, Admin | Kendi iş yükü |
| GET | `/api/health` | Herkes | Sağlık kontrolü |

## Sorun Giderme

- **`HATA: JWT_SECRET tanımlı değil`:** `backend/.env` dosyası eksik. `backend` klasöründe
  `.env.example` dosyasını `.env` olarak kopyalayın (bkz. Kurulum, adım 1).
- **`node:sqlite` bulunamadı / import hatası:** Node sürümünüz 22.5'ten eski demektir.
  `node -v` ile kontrol edin ve güncel LTS sürümü kurun.
- **"Port already in use" / port hatası:** 5000 (backend) veya 5173 (frontend) portu
  başka bir uygulama tarafından kullanılıyor olabilir. `backend/.env` içindeki `PORT`
  değerini değiştirip `frontend/vite.config.js` içindeki proxy hedefini de aynı porta
  güncelleyebilirsiniz.
- **`npm install` sırasında hata:** `node_modules` klasörünü silip tekrar `npm install`
  deneyin.

## Notlar ve Bilinen Sınırlamalar

Bu proje bir staj projesi kapsamında geliştirilmiştir; temel akışların tamamı çalışır
durumdadır, ancak aşağıdaki noktalar bilinçli olarak basitleştirilmiştir:

- Bildirimler yalnızca **uygulama içi**dir (30 saniyede bir güncellenir); e-posta/push
  bildirimi yoktur.
- Dosya yüklemeleri sunucu diskinde (`backend/uploads`) tutulur; bulut depolama
  entegrasyonu yoktur. Maksimum dosya boyutu 10 MB'dir.
- Kullanıcı kaydı yalnızca Admin üzerinden yapılır (herkese açık kayıt formu yoktur).
- `.env` dosyası repoya dahil edilmez; gerçek bir ortamda `JWT_SECRET` mutlaka uzun ve
  rastgele bir değerle değiştirilmelidir.
- Demo hesapları ve örnek veriler yalnızca geliştirme/gösterim içindir.

## Olası Geliştirmeler

E-posta bildirimleri, gerçek zamanlı güncellemeler (WebSocket), rapor dışa aktarma
(Excel/PDF), çoklu dil desteği, SLA (yanıt/çözüm süresi hedefleri) takibi.
