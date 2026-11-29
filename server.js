// لمّة - سيرفر بسيط بـ Node
// التشغيل: node server.js  ثم افتح http://localhost:3000
// التخزين: لو في DATABASE_URL بيستخدم Postgres (دائم)، غير كده db.json (محلي)
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const DB_FILE = path.join(ROOT, 'db.json');
const DATABASE_URL = process.env.DATABASE_URL || '';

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

// ---- storage: Postgres (DATABASE_URL) أو ملف db.json ----
let pool = null;
let db = null;
let saveQueue = Promise.resolve();

async function loadDB() {
  if (DATABASE_URL) {
    const { Pool } = require('pg');
    pool = new Pool({ connectionString: DATABASE_URL, ssl: { rejectUnauthorized: false } });
    await pool.query('CREATE TABLE IF NOT EXISTS kv (id TEXT PRIMARY KEY, doc JSONB NOT NULL)');
    const r = await pool.query("SELECT doc FROM kv WHERE id = 'db'");
    if (r.rows.length) return r.rows[0].doc;
    const fresh = structuredClone(seed);
    await pool.query('INSERT INTO kv (id, doc) VALUES ($1, $2)', ['db', JSON.stringify(fresh)]);
    return fresh;
  }
  try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch { return structuredClone(seed); }
}

function saveDB() {
  if (pool) {
    saveQueue = saveQueue.then(() =>
      pool.query('UPDATE kv SET doc = $1 WHERE id = $2', [JSON.stringify(db), 'db'])
        .catch(e => console.error('save error:', e.message))
    );
  } else {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
  }
}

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
    const sara = BOTS[0];
    setTimeout(() => { try { botSend(sara, user.handle, 'أهلا بيك في لمّة يا ' + user.name + '! 🎉 أنا سارة .. لو محتاج أي حاجة ابعتلي هنا. نورت ❤️'); } catch (e) {} }, 5000);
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
    const p = { id: ++db.nextId, author: u.name, handle: u.handle, text: b.text, likes: 0, at: Date.now() };
    db.threads.push(p); saveDB(); json(res, 201, p);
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
    db.chats[key].push(m); saveDB();
    if (other.isBot) {
      const bot = botByHandle(other.handle);
      if (bot) setTimeout(() => { try { botSend(bot, u.handle, botReply(bot, b.text)); } catch (e) { console.error('bot reply:', e.message); } }, 3000 + Math.floor(Math.random() * 8000));
    }
    json(res, 201, m);
  },
};


// ---- بوتات لمّة: شخصيات بتتفاعل كأنها ناس حقيقية ----
const BOTS = [
  { handle: 'sara_wanas', name: 'سارة ونس', posts: [
    'لمّة الخميس الجاي عندنا في الجيزة .. مين جاي؟ 🎉',
    'أحسن حاجة في الدنيا قعدة مع ناس تحبهم ☕',
    'جربوا لايف لمّة الليلة .. هتتسلوا أوي 😂',
    'لمّة العيلة يوم الجمعة مش بتتعوض ❤️'],
    replies: ['يا هلا بيك! نورت لمّة ✨', 'عجبني كلامك 😄', 'ههههه والله 🤣', 'تمام كده؟ تعالى اللايف الليلة', 'وحشتني القعدة دي والله ❤️'] },
  { handle: 'mariam', name: 'مريم حسن', posts: [
    'الحنين لأيام الكلية مالوش حل 🥹',
    'عملت كنافة النهاردة .. مين عايز ييجي يتذوق؟ 🍮',
    'الصحاب الحقيقيين بيعرفوا يضحكوك حتى في أصعب الأيام',
    'لمّة البنات بكرا .. مستنية كل واحدة تيجي بحكاية 💅'],
    replies: ['أيوه والله صح 😍', 'بجد؟ احكيلي أكتر!', 'ربنا يخليكي ليا ❤️', 'ههههه موتني 😂'] },
  { handle: 'khaled', name: 'خالد عادل', posts: [
    'اللايف الليلة الساعة ١٠ .. تحدي جديد ومفاجآت 🔥',
    'لمّة الصعايدة عملت تريند تاني .. عاش يا وحوش 💪',
    'مين عايز يشاركني تحدي الضحك؟ الخسران يدفع العشا 😂'],
    replies: ['ههههه عاش 💪', 'يا وحش! نورت', 'مستنيك في اللايف 🔥', 'تمام يا معلم'] },
  { handle: 'ahmed', name: 'أحمد كابتن', posts: [
    'لمّة الجيم بكرا الصبح .. مين مستعد يتمرن؟ 💪',
    'الأهلي كسب والدنيا لمّة ⚽🏆',
    'القهوة قبل التمرين ولا بعده؟ جاوبوا في الكومنتات ☕'],
    replies: ['يا كابتن! 💪', 'عاش يا بطل 🏆', 'قولتلي إيه النهاردة في التمرين؟ 😄', 'الله ينور عليك'] },
  { handle: 'nour', name: 'نور', posts: [
    'المطر والقهوة وأغنية قديمة .. لمّة الواحد مع نفسه ☔',
    'قرأت كتاب حلو أوي الفترة دي .. عايزة حد نتكلم عنه 📚',
    'النجوم الليلة حاجة تانية ✨ مين بيحب يتفرج عليها؟'],
    replies: ['يا قلبي انت 🥹', 'بحب الكلام ده', 'وحشتني أوي ❤️', 'نكمل الحوار ده في اللايف؟'] },
  { handle: 'laila', name: 'ليلى', posts: [
    'وصفة المحشي بتاع تيتة .. وريتها للعيلة كلها 🍇',
    'لمّة الأكل الحلو بتجمع الناس الحلوة 😋',
    'مين عنده وصفة ملوخية تضرب الرقم القياسي؟ 😂'],
    replies: ['تسلميلي يا قمر 😋', 'بعتلك الوصفة على الشات 📝', 'ههههه جعانتيني 😂', 'نورتي يا ليلى 🌙'] },
  { handle: 'karim', name: 'كريم', posts: [
    'لمّة الشغل من البيت محتاجة لمّة أونلاين كل يوم 😅',
    'جربت لعبة جديدة مع العيال في اللايف .. كانت فضيحة 😂',
    'التكنولوجيا لما بتلمّ الناس بتبقى حاجة جميلة'],
    replies: ['معاك حق والله', 'ههههه فضيحة بجد 😂', 'كلامك مظبوط 👌', 'ابعدلي اللينك'] },
];

const pick = a => a[Math.floor(Math.random() * a.length)];
const botByHandle = h => BOTS.find(b => b.handle === h);

function ensureBots() {
  for (const b of BOTS) {
    let u = db.users.find(x => x.handle === b.handle);
    if (!u) {
      const salt = crypto.randomBytes(8).toString('hex');
      u = { id: ++db.nextId, name: b.name, handle: b.handle, passHash: hash(crypto.randomBytes(16).toString('hex'), salt), salt, isBot: true, createdAt: Date.now() };
      db.users.push(u);
    }
    u.isBot = true;
  }
  saveDB();
}

function botReply(bot, text) {
  const t = text || '';
  if (/سلام|اهلا|أهلا|هاي|مرحب|صباح|مساء/.test(t)) return pick(['وعليكم السلام يا صديقي 🌸', 'أهلا بيك في لمّة! نورت ✨', 'يا هلا! عامل إيه؟']);
  if (/إزيك|ازيك|عامل إيه|عامل ايه|اخبارك|أخبارك/.test(t)) return pick(['الحمد لله تمام وإنت؟', 'بخير دايما لما بلمّ معاكو 😄 وإنت أخبارك؟', 'الحمد لله .. قاعد في لمّة زي ما انت شايف 😂']);
  if (/بحبك|وحشتيني|وحشتني/.test(t)) return pick(['وأنا أكتر ❤️', 'ربنا يخليك ❤️❤️', 'وحشتني والله .. تعالى نتلمّ']);
  if (/شكرا|تسلم/.test(t)) return pick(['العفو يا غالي 🌸', 'تسلم إيدك ❤️', 'ولا يهمك، ده واجبنا']);
  if (/[؟?]$/.test(t)) return pick(['سؤال حلو! خليني أفكر 🤔', 'هقولك على الحقيقة .. مش متأكد 😅 بس خلينا نسأل في اللايف', 'والله؟ احكيلي أكتر الأول']);
  return pick(bot.replies);
}

function botSend(fromBot, toHandle, text) {
  const key = [fromBot.handle, toHandle].sort().join(':');
  db.chats[key] = db.chats[key] || [];
  db.chats[key].push({ from: fromBot.handle, text, at: Date.now() });
  saveDB();
}

// نشاط دوري للبوتات: بوستات وخواطر ولايكات كل شوية
function botActivity() {
  if (!db) return;
  const roll = Math.random();
  const bot = pick(BOTS);
  if (roll < 0.55) {
    db.posts.push({ id: ++db.nextId, author: bot.name, handle: bot.handle, text: pick(bot.posts), likes: 10 + Math.floor(Math.random() * 900), at: Date.now() });
  } else if (roll < 0.8) {
    const humanPosts = db.posts.filter(p => !botByHandle(p.handle));
    const target = humanPosts[humanPosts.length - 1] || db.posts[db.posts.length - 1];
    if (target) target.likes += 1 + Math.floor(Math.random() * 5);
  } else {
    db.threads.push({ id: ++db.nextId, author: bot.name, handle: bot.handle, text: pick(bot.posts), likes: 5 + Math.floor(Math.random() * 300), at: Date.now() });
  }
  saveDB();
}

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

loadDB()
  .then(data => {
    db = data;
    ensureBots();
    setInterval(botActivity, 4 * 60 * 1000);
    server.listen(PORT, () => console.log(`لمّة شغال على http://localhost:${PORT} (تخزين: ${pool ? 'Postgres' : 'db.json'})`));
  })
  .catch(e => { console.error('فشل تحميل قاعدة البيانات:', e.message); process.exit(1); });
