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

app.use(express.static(path.join(__dirname, 'public')));

// صفحة معلومات السيرفر (كانت على / في النسخة الأصلية)
app.get('/status', (req, res) => {
  res.json({ service: 'Mukaabati public server', status: 'ok', online: io.engine.clientsCount });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', online: io.engine.clientsCount });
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

io.on('connection', (socket) => {
  socket.emit('server:welcome', { name: socket.data.name, online: io.engine.clientsCount });
  socket.broadcast.emit('game:data', {
    type: 'presence',
    action: 'join',
    id: socket.id,
    name: socket.data.name,
  });

  socket.on('game:data', (data) => {
    if (!data || typeof data !== 'object') return;
    // تمرير أحداث اللعب والدردشة مع تحديد أقصى طول لرسالة الدردشة
    if (data.type === 'chat' && typeof data.text === 'string') data.text = data.text.slice(0, 300);
    socket.broadcast.emit('game:data', data);
  });

  socket.on('disconnect', () => {
    socket.broadcast.emit('game:data', {
      type: 'presence',
      action: 'leave',
      id: socket.id,
      name: socket.data.name,
    });
  });
});

const port = process.env.PORT || 3000;
server.listen(port, '0.0.0.0', () => console.log(`Mukaabati server listening on ${port}`));
