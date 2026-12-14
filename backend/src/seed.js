// Veritabanını tamamen sıfırlayıp örnek (demo) verilerle yeniden oluşturur.
// Kullanım: npm run seed
const fs = require('fs');
const path = require('path');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'itdesk.sqlite');

['', '-shm', '-wal'].forEach((suffix) => {
  const file = DB_PATH + suffix;
  if (fs.existsSync(file)) fs.unlinkSync(file);
});

console.log('Eski veritabanı silindi, yeniden oluşturuluyor...');
require('./db'); // db.js, dosya yoksa şemayı kurup örnek verileri otomatik ekler
console.log('Tamamlandı. Sunucuyu başlatabilirsiniz: npm run dev');
