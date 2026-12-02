const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET'] },
  transports: ['websocket', 'polling'],
});

const DB_FILE = process.env.ACCOUNTS_FILE || path.join(__dirname, 'accounts.json');
let accounts = {};
try {
  accounts = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
} catch {
  accounts = {};
}
function saveAccounts() {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(accounts, null, 2));
  } catch (err) {
    console.error('تعذر حفظ ملف الحسابات:', err.message);
  }
}

/* ================= عالم السيرفر =================
   عالم السيرفر يُحفظ على الخادم فقط ومستقل تماماً عن أي عالم فردي على جهاز اللاعب.
   لا يُقرأ من المتصفح ولا يُرسل إليه إلا كلقطة للقراءة. */
const WORLD_FILE = process.env.WORLD_FILE || path.join(__dirname, 'data', 'server-world.json');
let worldEdits = {};
try {
  const parsed = JSON.parse(fs.readFileSync(WORLD_FILE, 'utf8'));
  if (parsed && parsed.edits && typeof parsed.edits === 'object') worldEdits = parsed.edits;
} catch {
  worldEdits = {};
}
let worldSaveTimer = null;
function saveWorld() {
  try {
    fs.mkdirSync(path.dirname(WORLD_FILE), { recursive: true });
    fs.writeFileSync(WORLD_FILE, JSON.stringify({ edits: worldEdits, at: Date.now() }));
  } catch (err) {
    console.error('تعذر حفظ عالم السيرفر:', err.message);
  }
}
function scheduleWorldSave() {
  clearTimeout(worldSaveTimer);
  worldSaveTimer = setTimeout(saveWorld, 800);
}

// عدد مكعبات عالم السيرفر — مفيد للتحقق من أن العالم خادمي وليس محلياً
app.get('/api/world', (req, res) => {
  res.json({ mode: 'server', blocks: Object.keys(worldEdits).length });
});

app.use(express.static(path.join(__dirname, 'public')));

// صفحتان منفصلتان: اللعب الفردي وحده، والسيرفر وحده.
// نفس هيكل اللعبة يُقدَّم مع وضع محدد مسبقاً (data-mode) بدل تكرار الملفات.
const GAME_SHELL = path.join(__dirname, 'public', 'game.html');
function serveGameShell(mode) {
  return (req, res) => {
    fs.readFile(GAME_SHELL, 'utf8', (err, html) => {
      if (err) return res.status(500).type('text').send('ملف اللعبة غير موجود على السيرفر');
      res
        .type('html')
        .set('Cache-Control', 'no-store')
        .send(html.replace('<html lang="ar" dir="rtl">', `<html lang="ar" dir="rtl" data-mode="${mode}">`));
    });
  };
}

// لعب فردي: لا يتصل بالسيرفر ولا يحمّل socket.io
app.get('/single.html', serveGameShell('offline'));
// سيرفر: متعدد اللاعبين والدردشة
app.get('/server.html', serveGameShell('online'));

// صفحة معلومات السيرفر (كانت على / في النسخة الأصلية)
app.get('/status', (req, res) => {
  res.json({
    service: 'Mukaabati public server',
    status: 'ok',
    online: io.engine.clientsCount,
    game: fs.existsSync(path.join(__dirname, 'public', 'game.html')) ? 'ready' : 'missing',
  });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', online: io.engine.clientsCount });
});

// توافق للخلف: /game.html?mode=online|offline
app.get('/game.html', (req, res, next) => {
  const q = String(req.query.mode || '').toLowerCase();
  if (q === 'online' || q === 'server' || q === 'multiplayer') return serveGameShell('online')(req, res);
  if (q === 'offline' || q === 'single') return serveGameShell('offline')(req, res);
  next();
});

// ملف اللعبة نفسه (يُرفع لاحقاً إلى جذر المشروع باسم game.html)
app.get('/game.html', (req, res) => {
  const gamePath = path.join(__dirname, 'game.html');
  if (fs.existsSync(gamePath)) return res.sendFile(gamePath);
  res.status(404).json({ error: 'ملف اللعبة game.html غير موجود على الخادم بعد' });
});

function safeUser(s) {
  return /^[a-zA-Z0-9_]{3,16}$/.test(s || '');
}

io.use((socket, next) => {
  const { username = '', password = '', mode = 'guest' } = socket.handshake.auth || {};

  if (mode === 'guest') {
    socket.data.name = (username || 'لاعب').slice(0, 16);
    socket.data.user = 'guest_' + socket.id;
    return next();
  }

  if (!safeUser(username) || typeof password !== 'string' || password.length < 8 || password.length > 72) {
    return next(new Error('بيانات غير صالحة: اسم المستخدم من 3 إلى 16 حرفاً إنجليزياً وكلمة المرور 8 أحرف على الأقل'));
  }

  if (mode === 'register') {
    if (accounts[username]) return next(new Error('هذا الاسم مسجل بالفعل، اختر اسماً آخر'));
    try {
      accounts[username] = bcrypt.hashSync(password, 10);
      saveAccounts();
    } catch {
      return next(new Error('تعذر إنشاء الحساب، حاول مرة أخرى'));
    }
    socket.data.name = username;
    socket.data.user = username;
    return next();
  }

  if (mode === 'login') {
    if (!accounts[username] || !bcrypt.compareSync(password, accounts[username])) {
      return next(new Error('الاسم غير مسجل أو كلمة المرور خاطئة'));
    }
    socket.data.name = username;
    socket.data.user = username;
    return next();
  }

  next(new Error('وضع دخول غير معروف'));
});

// اللاعبون المتصلون حالياً (الاسم والموقع) — تُستخدم لإظهار اللاعبين لمن يدخل لاحقاً
const players = new Map();
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);

io.on('connection', (socket) => {
  players.set(socket.id, { id: socket.id, name: socket.data.name, x: 0, y: 0, z: 0, yaw: 0, pos: false });

  socket.emit('server:welcome', { name: socket.data.name, online: io.engine.clientsCount });
  socket.emit('players:list', Array.from(players.values()).filter((p) => p.id !== socket.id && p.pos));

  // لقطة عالم السيرفر: كل داخل جديد يستلم نفس العالم المشترك
  socket.emit('game:data', { type: 'world', edits: worldEdits, blocks: Object.keys(worldEdits).length });

  socket.broadcast.emit('game:data', {
    type: 'move',
    id: socket.id,
    name: socket.data.name,
    x: 0, y: 0, z: 0, yaw: 0,
  });

  socket.on('game:data', (data) => {
    if (!data || typeof data !== 'object') return;

    // لقطة العالم تُطلب من العميل بعد تسجيل مستمعيه، فلا تضيع بسبب ترتيب الاتصال
    if (data.type === 'world:request') {
      socket.emit('game:data', { type: 'world', edits: worldEdits, blocks: Object.keys(worldEdits).length });
      return;
    }

    // هوية المرسل تُضاف في السيرفر ولا يُسمح للعميل بانتحالها
    const out = { ...data, id: socket.id, name: socket.data.name };
    if (data.type === 'chat' && typeof data.text === 'string') out.text = data.text.slice(0, 300);

    if (data.type === 'move') {
      const p = players.get(socket.id);
      if (p) {
        p.x = num(data.x); p.y = num(data.y); p.z = num(data.z);
        p.yaw = num(data.yaw); p.pos = true;
      }
    }

    if (data.type === 'block') {
      const x = Math.floor(num(data.x)), y = Math.floor(num(data.y)), z = Math.floor(num(data.z));
      const b = Math.floor(num(data.b));
      if (b < 0 || b > 16) return;
      out.x = x; out.y = y; out.z = z; out.b = b;
      // تعديلات عالم السيرفر تُحفظ على الخادم وحده
      worldEdits[`${x},${y},${z}`] = b;
      scheduleWorldSave();
    }

    socket.broadcast.emit('game:data', out);
  });

  socket.on('disconnect', () => {
    players.delete(socket.id);
    socket.broadcast.emit('game:data', { type: 'leave', id: socket.id });
  });
});

const port = process.env.PORT || 3000;
server.listen(port, '0.0.0.0', () => console.log(`Mukaabati server listening on ${port}`));
