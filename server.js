// لمّة — سيرفر بسيط بصفر مكتبات خارجية (Node 18+)
// شغّال بحسابات ومنشورات وخواطر ودردشة مخزنة في ملف db.json
// التشغيل: node server.js  ثم افتح http://localhost:3000
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const DB_FILE = path.join(ROOT, 'db.json');

const seed = {
  users: [], // {id, name, handle, passHash, salt, createdAt}
  tokens: {}, // token -> userId
  posts: [
    { id: 1, author: 'مريم حسن', handle: 'mariam', text: 'لمّة أصحاب الكلية بعد ٣ سنين .. الحنين ده مالوش حل', likes: 4200, at: Date.now() - 7200e3 },
    { id: 2, author: 'خالد عادل', handle: 'khaled', text: 'أجمد حاجة في لمّة إنك تقدر تعمل لايف وتلم ناس من كل المحافظات في ثانية', likes: 892, at: Date.now() - 14400e3 },
  ],
  threads: [
    { id: 1, author: 'سارة ونس', handle: 'sara_wanas', text: 'مين جاي لمّة الخميس؟', likes: 2100, at: Date.now() - 1800e3 },
  ],
  chats: {}, // key: pairId (userA:userB) -> [{from, text, at}]
  nextId: 100,
};
function loadDB() { try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch { return structuredClone(seed); } }
function saveDB() { fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2)); }
let db = loadDB();

const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
const auth = req => { const t = (req.headers.authorization || '').replace('Bearer ', ''); const uid = db.tokens[t]; return db.users.find(u => u.id === uid) || null; };
const body = req => new Promise((res, rej) => { let d = ''; req.on('data', c => d += c); req.on('end', () => { try { res(d ? JSON.parse(d) : {}); } catch (e) { rej(e); } }); req.on('error', rej); });
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };

const routes = {
  'POST /api/signup': async (req, res) => {
    const b = await body(req);
    if (!b.name || !b.handle || !b.password) return json(res, 400, { error: 'name, handle, password مطلوبين' });
    if (db.users.some(u => u.handle === b.handle)) return json(res, 409, { error: 'الهاندل ده محجوز' });
    const salt = crypto.randomBytes(8).toString('hex');
    const user = { id: ++db.nextId, name: b.name, handle: b.handle, passHash: hash(b.password, salt), salt, createdAt: Date.now() };
    db.users.push(user);
    const token = crypto.randomBytes(24).toString('hex');
    db.tokens[token] = user.id; saveDB();
    json(res, 201, { token, user: { id: user.id, name: user.name, handle: user.handle } });
  },
  'POST /api/login': async (req, res) => {
    const b = await body(req);
    const user = db.users.find(u => u.handle === b.handle);
    if (!user || hash(b.password || '', user.salt) !== user.passHash) return json(res, 401, { error: 'بيانات الدخول غلط' });
    const token = crypto.randomBytes(24).toString('hex');
    db.tokens[token] = user.id; saveDB();
    json(res, 200, { token, user: { id: user.id, name: user.name, handle: user.handle } });
  },
  'GET /api/me': async (req, res) => {
    const u = auth(req); if (!u) return json(res, 401, { error: 'مفيش جلسة' });
    json(res, 200, { id: u.id, name: u.name, handle: u.handle });
  },
  'GET /api/chats': async (req, res) => {
    const u = auth(req); if (!u) return json(res, 401, { error: 'سجل دخول الأول' });
    const out = [];
    for (const [key, msgs] of Object.entries(db.chats)) {
      const parts = key.split(':');
      if (!parts.includes(u.handle) || !msgs.length) continue;
      const otherH = parts.find(h => h !== u.handle);
      const other = db.users.find(x => x.handle === otherH);
      const last = msgs[msgs.length - 1];
      out.push({ handle: otherH, name: other ? other.name : otherH, last: last.text, at: last.at });
    }
    json(res, 200, out.sort((a, b) => b.at - a.at));
  },
  'GET /api/posts': async (req, res) => json(res, 200, db.posts.slice().sort((a, b2) => b2.at - a.at)),
  'POST /api/posts': async (req, res) => {
    const u = auth(req); if (!u) return json(res, 401, { error: 'سجل دخول الأول' });
    const b = await body(req);
    if (!b.text) return json(res, 400, { error: 'النص مطلوب' });
    const p = { id: ++db.nextId, author: u.name, handle: u.handle, text: b.text, likes: 0, at: Date.now() };
    db.posts.push(p); saveDB(); json(res, 201, p);
  },
  'GET /api/threads': async (req, res) => json(res, 200, db.threads.slice().sort((a, b2) => b2.at - a.at)),
  'POST /api/threads': async (req, res) => {
    const u = auth(req); if (!u) return json(res, 401, { error: 'سجل دخول الأول' });
    const b = await body(req);
    if (!b.text) return json(res, 400, { error: 'النص مطلوب' });
    const t = { id: ++db.nextId, author: u.name, handle: u.handle, text: b.text, likes: 0, at: Date.now() };
    db.threads.push(t); saveDB(); json(res, 201, t);
  },
  'GET /api/chat': async (req, res, q) => {
    const u = auth(req); if (!u) return json(res, 401, { error: 'سجل دخول الأول' });
    const withH = q.get('with'); if (!withH) return json(res, 400, { error: '?with=handle مطلوب' });
    const other = db.users.find(x => x.handle === withH); if (!other) return json(res, 404, { error: 'مستخدم مش موجود' });
    const key = [u.handle, other.handle].sort().join(':');
    json(res, 200, db.chats[key] || []);
  },
  'POST /api/chat': async (req, res, q) => {
    const u = auth(req); if (!u) return json(res, 401, { error: 'سجل دخول الأول' });
    const b = await body(req);
    const other = db.users.find(x => x.handle === b.with); if (!other) return json(res, 404, { error: 'مستخدم مش موجود' });
    if (!b.text) return json(res, 400, { error: 'النص مطلوب' });
    const key = [u.handle, other.handle].sort().join(':');
    db.chats[key] = db.chats[key] || [];
    const m = { from: u.handle, text: b.text, at: Date.now() };
    db.chats[key].push(m); saveDB(); json(res, 201, m);
  },
};

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const route = routes[req.method + ' ' + url.pathname];
  try {
    if (route) return await route(req, res, url.searchParams);
    if (req.method !== 'GET') return json(res, 404, { error: 'مش موجود' });
    let p = decodeURIComponent(url.pathname); if (p === '/') p = '/index.html';
    const file = path.join(ROOT, path.normalize(p).replace(/^([/\\])+/, ''));
    if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); return res.end('مش موجود'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    });
  } catch (e) { json(res, 500, { error: 'خطأ في السيرفر' }); }
});
server.listen(PORT, () => console.log(`لمّة شغال على http://localhost:${PORT}`));
