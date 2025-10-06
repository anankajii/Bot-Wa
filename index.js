const { Client, LocalAuth } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");
const QRCode = require('qrcode');
const fs = require("fs");
const cron = require("node-cron");
const moment = require('moment-timezone');
const express = require("express");
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Storage directory (use persistent volume in Railway)
const STORAGE_DIR = process.env.STORAGE_DIR || path.join(__dirname, 'storage');
if (!fs.existsSync(STORAGE_DIR)) {
  fs.mkdirSync(STORAGE_DIR, { recursive: true });
}
// File penyimpanan tugas
const tasksFile = path.join(STORAGE_DIR, 'tasks.json');
if (!fs.existsSync(tasksFile)) {
  fs.writeFileSync(tasksFile, JSON.stringify({}));
}

function loadTasks() {
  try {
    const raw = fs.readFileSync(tasksFile, 'utf8');
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    // If file accidentally contains an array (older format), convert to empty map
    if (Array.isArray(parsed)) {
      return {};
    }
    if (parsed && typeof parsed === 'object') return parsed;
    return {};
  } catch (err) {
    console.error('Failed to load tasks.json:', err && err.stack ? err.stack : err);
    return {};
  }
}

function saveTasks(tasks) {
  fs.writeFileSync(tasksFile, JSON.stringify(tasks, null, 2));
}

// Inisialisasi WhatsApp client
const client = new Client({
  authStrategy: new LocalAuth({ dataPath: path.join(STORAGE_DIR, 'auth') }),
  puppeteer: {
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--no-first-run",
      "--disable-gpu"
    ],
    // executablePath will be set below if available on the host (Windows/Linux common paths)
  },
});

// attempt to detect Chrome/Chromium on common paths and set puppeteer executablePath
try {
  const commonPaths = [];
  if (process.platform === 'win32') {
    commonPaths.push(
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files\\Chromium\\Application\\chrome.exe'
    );
  } else if (process.platform === 'linux') {
    commonPaths.push(
      '/usr/bin/google-chrome-stable',
      '/usr/bin/google-chrome',
      '/usr/bin/chromium-browser',
      '/usr/bin/chromium'
    );
  } else if (process.platform === 'darwin') {
    commonPaths.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
  }

  // allow override with env var
  if (process.env.CHROME_PATH) commonPaths.unshift(process.env.CHROME_PATH);

  const setPath = commonPaths.find((p) => fs.existsSync(p));
  if (setPath) {
    // assign executablePath into client's puppeteer options
    client.pupPageOptions = client.pupPageOptions || {};
    // whatsapp-web.js exposes puppeteer options via constructor; set directly on internal options if present
    if (client.options && client.options.puppeteer) {
      client.options.puppeteer.executablePath = setPath;
    }
    console.log('Using Chrome/Chromium executable:', setPath);
  } else {
    console.log('No local Chrome/Chromium found in common paths. If you see Chromium crashes, consider installing Chrome or setting CHROME_PATH env var.');
  }
} catch (err) {
  console.error('Error while detecting Chrome path:', err && err.stack ? err.stack : err);
}

// QR Code muncul di terminal (dan disimpan untuk endpoint /qr)
let latestQr = null;
client.on("qr", (qr) => {
  latestQr = qr;
  qrcode.generate(qr, { small: true });
});

// Bot siap digunakan
client.on("ready", () => {
  console.log("✅ Bot siap digunakan di WhatsApp!");
});

// Menu utama
function sendMenu(chatId) {
  client.sendMessage(
    chatId,
    `📚 *MENU UTAMA*\n\n` +
      `1️⃣ Tambah Tugas\n` +
      `2️⃣ Lihat Tugas\n` +
      `3️⃣ Hapus Tugas\n` +
      `4️⃣ Keluar\n\n` +
      `Ketik "menu" kapan saja untuk membuka menu ini kembali.\n\n` +
      `🧠 Contoh tambah tugas:\n` +
      `/tugas Belajar Java - 2025-10-07 14:00\n\n` +
      `Supported BY:KAJIISTD`
  );
}

let userState = {};

// Handler pesan
client.on("message", async (msg) => {
  const chatId = msg.from;
  const text = msg.body.trim();
  let tasks = loadTasks();

  if (text.toLowerCase() === "menu") {
    sendMenu(chatId);
    return;
  }

  if (text === "1") {
    userState[chatId] = { action: "add" };
    return msg.reply(
      "✏️ Masukkan tugas dengan format:\n/tugas [Nama Tugas] - [YYYY-MM-DD HH:MM]\n\nContoh:\n/tugas Belajar Java - 2025-10-07 14:00"
    );
  }

  // handle /tugas with regex (name - YYYY-MM-DD HH:MM)
  if (text.startsWith("/tugas")) {
    const match = text.match(/\/tugas\s+(.+?)\s*-\s*(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})\s*$/i);
    if (!match) {
      return msg.reply("⚠️ Format salah!\nGunakan: /tugas Nama Tugas - YYYY-MM-DD HH:MM\nContoh: /tugas Belajar Java - 2025-10-07 14:00");
    }

    const name = match[1].trim();
    const datetimeRaw = match[2].trim();
    const m = moment.tz(datetimeRaw, 'YYYY-MM-DD HH:mm', 'Asia/Jakarta');
    if (!m.isValid()) {
      return msg.reply('⚠️ Format tanggal/waktu tidak valid. Gunakan: YYYY-MM-DD HH:MM (contoh: 2025-10-07 14:00)');
    }

    if (!tasks[chatId]) tasks[chatId] = [];
    const iso = m.toISOString();
    tasks[chatId].push({ name, deadline: iso, jid: chatId });
    saveTasks(tasks);

    return msg.reply(`✅ Tugas *${name}* berhasil ditambahkan!\n⏰ Deadline: ${m.format('YYYY-MM-DD HH:mm')} (WIB)`);
  }

  if (text === "2") {
  if (!tasks[chatId] || tasks[chatId].length === 0)
    return msg.reply("📭 Kamu belum punya tugas.");

  let list = "📋 *Daftar Tugasmu:*\n\n";
  tasks[chatId].forEach((t, i) => {
    const m = moment.tz(t.deadline, 'Asia/Jakarta'); // convert ke WIB
    list += `${i + 1}. ${t.name} - ${m.format('YYYY-MM-DD HH:mm')} WIB\n`;
  });
  return msg.reply(list);
}

  if (text === "3") {
    if (!tasks[chatId] || tasks[chatId].length === 0)
      return msg.reply("📭 Tidak ada tugas untuk dihapus.");

  const userTasks = tasks[chatId] || [];
  let list = userTasks.map((t, i) => `${i + 1}. ${t.name}`).join("\n");
    userState[chatId] = { action: "delete" };
    return msg.reply(`🗑️ Pilih nomor tugas yang ingin dihapus:\n${list}`);
  }

  if (userState[chatId] && userState[chatId].action === "delete") {
    const index = parseInt(text);
    if (!isNaN(index) && index > 0 && tasks[chatId] && index <= tasks[chatId].length) {
      const removed = tasks[chatId].splice(index - 1, 1)[0];
      saveTasks(tasks);
      delete userState[chatId];
      return msg.reply(`✅ Tugas *${removed.name}* sudah dihapus.`);
    } else {
      return msg.reply("⚠️ Nomor tidak valid.");
    }
  }

  if (text === "4") {
    return msg.reply("👋 Terima kasih! Sampai jumpa lagi.");
  }

  // Fallback: jika tidak ada command yang cocok dan tidak sedang dalam flow, beri tahu untuk ketik menu
  // (ini menghindari pesan kosong ketika user memasukkan kata kunci yang tidak dikenali)
  if (!userState[chatId]) {
    return msg.reply('Ketik "menu" untuk memulai.');
  }
});

// Reminder otomatis tiap 5 menit
cron.schedule("*/5 * * * *", () => {
  const now = moment.tz('Asia/Jakarta'); // WIB
  let tasks = loadTasks();

  for (const chatId in tasks) {
    tasks[chatId].forEach((t) => {
      const dl = moment.tz(t.deadline, 'Asia/Jakarta');
      const diff = dl.diff(now, 'minutes'); // selisih dalam menit
      if (diff > 0 && diff < 30) {
        client.sendMessage(chatId, `⏰ *Pengingat!* Tugas *${t.name}* akan berakhir dalam ${diff} menit!`);
      }
    });
  }
});

// Jalankan server express (opsional)
app.get("/", (_, res) => res.send("🚀 WhatsApp Reminder Bot aktif!"));

// Endpoint untuk menampilkan QR sebagai gambar PNG (berguna jika QR di logs terpotong)
app.get('/qr', async (req, res) => {
  if (!latestQr) return res.status(404).send('QR belum tersedia. Jalankan client dan lihat logs.');
  try {
    const buffer = await QRCode.toBuffer(latestQr, { type: 'png', errorCorrectionLevel: 'H', margin: 1, width: 400 });
    res.set('Content-Type', 'image/png');
    return res.send(buffer);
  } catch (err) {
    console.error('Gagal generate QR image:', err && err.stack ? err.stack : err);
    return res.status(500).send('Gagal generate QR');
  }
});

app.listen(PORT, () => console.log(`Server berjalan di http://localhost:${PORT}`));

// Start client with retries to tolerate transient Chromium/page crashes
async function startClientWithRetry(attempts = 3, delayMs = 5000) {
  for (let i = 1; i <= attempts; i++) {
    try {
      console.log(`Starting WhatsApp client (attempt ${i}/${attempts})`);
      await client.initialize();
      console.log('WhatsApp client initialized successfully');
      return;
    } catch (err) {
      console.error(`client.initialize() failed on attempt ${i}:`, err && err.stack ? err.stack : err);
      if (i < attempts) {
        console.log(`Retrying in ${delayMs}ms...`);
        await new Promise((res) => setTimeout(res, delayMs));
      } else {
        console.error('All startup attempts failed. Will keep trying in background.');
        // schedule background retry (longer delay)
        setTimeout(() => startClientWithRetry(attempts, delayMs), delayMs * 6);
        return;
      }
    }
  }
}

startClientWithRetry().catch((e) => console.error('Unexpected error starting client:', e));

// Global error handlers to prevent process exit on Puppeteer/whatsapp-web.js protocol errors
process.on('unhandledRejection', (reason, p) => {
  console.error('Unhandled Rejection at:', p, 'reason:', reason && reason.stack ? reason.stack : reason);
  // try to restart client after short delay
  setTimeout(() => startClientWithRetry(), 5000);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err && err.stack ? err.stack : err);
  // try to restart client after short delay
  setTimeout(() => startClientWithRetry(), 5000);
});
