// server.js
const express = require('express');
const QRCode = require('qrcode');
const { client } = require('./index.js'); // ambil client dari index.js

const app = express();
const PORT = process.env.PORT || 3000;

let latestQR = null;

// Simpan QR terakhir
client.on('qr', (qr) => {
  latestQR = qr;
});

// Endpoint untuk menampilkan QR
app.get('/qr', async (req, res) => {
  if (!latestQR) return res.send('QR Code belum tersedia, tunggu beberapa saat...');
  try {
    const qrImg = await QRCode.toDataURL(latestQR);
    res.send(`<h2>Scan QR WhatsApp</h2><img src="${qrImg}" alt="QR Code" />`);
  } catch (err) {
    console.error('Gagal membuat QR image:', err);
    res.status(500).send('Terjadi kesalahan saat men-generate QR Code.');
  }
});

// Status server
app.get('/', (_, res) => res.send('🚀 Server QR WhatsApp aktif!'));

app.listen(PORT, () => console.log(`Server QR berjalan di http://localhost:${PORT}/qr`));
