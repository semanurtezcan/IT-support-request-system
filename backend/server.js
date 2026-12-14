require('dotenv').config();

if (!process.env.JWT_SECRET) {
  console.error(
    'HATA: JWT_SECRET tanımlı değil.\n' +
    'backend klasöründe ".env.example" dosyasını ".env" adıyla kopyalayıp JWT_SECRET değerini doldurun.'
  );
  process.exit(1);
}

const app = require('./src/app');

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`IT Destek API çalışıyor: http://localhost:${PORT}`);
});
