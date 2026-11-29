// لمّة — تطبيق ويب PWA (واجهة أمامية)
// لو server.js شغال: حسابات وبوستات ودردشة حقيقية من /api (وضع "لايف").
// لو مفيش سيرفر: يشتغل بالبيانات التجريبية (وضع "ديمو").
const $app = document.getElementById('app');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ---------- طبقة الـ API ----------
const API = {
  live: false,                 // هل السيرفر متاح؟
  token: localStorage.getItem('lamma_token') || '',
  user: null,
  async call(method, path, body) {
    const res = await fetch('/api' + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(this.token ? { Authorization: 'Bearer ' + this.token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'خطأ'), { status: res.status, data });
    return data;
  },
  async detect() {
    try { const u = await this.call('GET', '/me'); this.live = true; this.user = u; return 'authed'; }
    catch (e) {
      if (e.status === 401) { this.live = true; return 'need-auth'; }
      this.live = false; return 'demo';
    }
  },
  async signup(name, handle, password) { const r = await this.call('POST', '/signup', { name, handle, password }); this.token = r.token; this.user = r.user; localStorage.setItem('lamma_token', r.token); },
  async login(handle, password) { const r = await this.call('POST', '/login', { handle, password }); this.token = r.token; this.user = r.user; localStorage.setItem('lamma_token', r.token); },
  logout() { this.token = ''; this.user = null; localStorage.removeItem('lamma_token'); },
};

// ---------- بيانات الديمو ----------
const DEMO = {
  user: { name:'إسلام هاني', handle:'islam', coins:1250 },
  stories: [
    {n:'سارة',h:['#ff2d8f','#ff8f5e'],live:true},{n:'أحمد',h:['#7b2ff7','#22d3ee'],live:true},
    {n:'مريم',h:['#f72585','#ffd166']},{n:'كريم',h:['#4361ee','#9d4edd']},
    {n:'نور',h:['#06d6a0','#22d3ee']},{n:'ليلى',h:['#ff5e62','#ff9966']}],
  posts: [
    {n:'مريم حسن',u:'@mariam',t:'من ساعتين',photo:['#ff2d8f','#7b2ff7','#22d3ee'],likes:'4.2 ألف',cm:'318',sh:'96',x:'لمّة أصحاب الكلية بعد ٣ سنين .. الحنين ده مالوش حل'},
    {n:'خالد عادل',u:'@khaled',t:'من ٤ ساعات',photo:['#4361ee','#9d4edd','#ff8f5e'],likes:'892',cm:'74',sh:'210',x:'أجمد حاجة في لمّة إنك تقدر تعمل لايف وتلم ناس من كل المحافظات في ثانية .. جربوا الليلة'}],
  videos: [
    {t:'عملنا أكبر لمّة لايف في مصر .. شوفوا حصل إيه',ch:'سارة_ونس',v:'1.2 مليون مشاهدة · من ٣ أيام',h:['#ff2d8f','#7b2ff7']},
    {t:'تحدي المطبخ المصري مع العيلة',ch:'مريم حسن',v:'340 ألف مشاهدة · من أسبوع',h:['#f72585','#ffd166']},
    {t:'جولة في وسط البلد بالليل',ch:'خالد عادل',v:'98 ألف مشاهدة · من يومين',h:['#4361ee','#22d3ee']}],
  chats: [
    {id:'sara',n:'سارة_ونس',m:'هستناك في اللايف الليلة',t:'دلوقتي',u:2,on:true,h:['#ff2d8f','#ff8f5e']},
    {id:'ahmed',n:'أحمد كابتن',m:'بعتلك الوردة، شوفتها؟',t:'من ٥ د',u:1,on:true,h:['#7b2ff7','#22d3ee']},
    {id:'mariam',n:'مريم حسن',m:'الصورة عجبتني جدا',t:'من ساعة',u:0,on:false,h:['#f72585','#ffd166']}],
  msgs: { sara:[{me:false,x:'عامل إيه يا صاحبي'},{me:true,x:'الحمد لله، إنت أخبارك إيه'},{me:false,x:'هستناك في اللايف الليلة'}] },
  gifts: [
    {n:'وردة',ic:'🌹',c:'#ff5db1',p:10},{n:'قلب',ic:'❤️',c:'#ff2d5e',p:50},{n:'قهوة',ic:'☕',c:'#a26b3f',p:100},
    {n:'أسد',ic:'🦁',c:'#ff9e00',p:299},{n:'عربية',ic:'🚗',c:'#7b2ff7',p:999},{n:'صاروخ',ic:'🚀',c:'#ff5e62',p:1999},
    {n:'بوكس الحب',ic:'💝',c:'#ff2d8f',p:1314},{n:'نجمة لمّة',ic:'⭐',c:'#f72585',p:777}],
  profileVids: [['#ff2d8f','#7b2ff7','125 ألف'],['#4361ee','#22d3ee','89 ألف'],['#f72585','#ffd166','240 ألف'],['#06d6a0','#22d3ee','56 ألف'],['#7b2ff7','#ff8f5e','1.2 مليون'],['#ff5e62','#ff9966','34 ألف']],
};

// ---------- حالة التطبيق ----------
const S = { tab:'home', chat:null, settings:false, ptab:'vids', liked:false, followed:false,
  draft:'', gift:null, giftSent:false, liveComments:[{n:'نور',x:'جميل اوي'},{n:'كريم',x:'🔥🔥'}], liveDraft:'',
  convo:{}, notif:true, priv:false,
  // وضع اللايف
  authMode:'login', authErr:'', authName:'', authHandle:'', authPass:'',
  livePosts:[], liveThreads:[], liveChats:[], liveMsgs:[], newChatHandle:'',
  demoThreads:[
    {n:'سارة ونس',u:'@sara_wanas',t:'من ٣٠ د',x:'مين جاي لمّة الخميس؟ 🔥',l:'2.1 ألف',r:'340',c:'512'},
    {n:'كابتن أحمد',u:'@captain',t:'من ساعة',x:'اللايف الليلة الساعة ٩، متخلفوش',l:'845',r:'96',c:'130'}],
};

const me = () => API.live && API.user ? { name: API.user.name, handle: API.user.handle } : DEMO.user;
const ago = ts => { const d = Date.now() - ts; const m = Math.floor(d / 60000); if (m < 1) return 'دلوقتي'; if (m < 60) return `من ${m} د`; const h = Math.floor(m / 60); if (h < 24) return `من ${h} ساعة`; return `من ${Math.floor(h / 24)} يوم`; };
const HUES = ['#ff2d8f','#7b2ff7','#4361ee','#06d6a0','#f72585','#ff9e00'];
const hue = str => { let h = 0; for (const c of String(str)) h = (h * 31 + c.codePointAt(0)) >>> 0; return [HUES[h % HUES.length], HUES[(h >> 3) % HUES.length]]; };

const av = (l,h1,h2,s,ring) => `<span class="av" style="width:${s}px;height:${s}px;font-size:${Math.round(s*0.4)}px;background:linear-gradient(135deg,${h1},${h2});${ring?`box-shadow:0 0 0 2.5px ${ring}`:''}">${esc(l)}</span>`;
const avFor = (name,s,ring) => { const [a,b] = hue(name); return av((name||'؟').trim()[0],a,b,s,ring); };
const toastEl = (txt) => { const t=document.createElement('div'); t.className='toast'; t.textContent=txt; $app.appendChild(t); setTimeout(()=>t.remove(),1800); };
const statusBar = `<div class="appbar" style="padding-bottom:0"><span style="font-size:13px;font-weight:700">9:41</span><span style="font-size:12px">📶 🔋</span></div>`;
const tabBar = () => {
  const item=(t,ic,l)=>`<button class="tab ${S.tab===t?'on':''}" data-go="${t}"><span style="font-size:21px">${ic}</span><span>${l}</span></button>`;
  return `<div class="tabbar">${item('home','🏠','الرئيسية')}${item('short','▶️','شورت')}${item('watch','🎬','فيديو')}${item('threads','✏️','خواطر')}${item('chat','💬','دردشة')}${item('profile','👤','الملف')}</div>`;
};

// ---------- تحميل بيانات اللايف ----------
async function loadLive() {
  if (!API.live || !API.user) return;
  try { S.livePosts = await API.call('GET','/posts'); } catch {}
  try { S.liveThreads = await API.call('GET','/threads'); } catch {}
  try { S.liveChats = await API.call('GET','/chats'); } catch {}
}

// ---------- شاشة الدخول ----------
const authScreen = () => `
  <div style="flex:1;display:flex;flex-direction:column;justify-content:center;padding:0 28px;gap:14px">
    <div style="text-align:center;margin-bottom:14px">
      <div class="logo" style="font-size:52px">لمّة</div>
      <div class="dim" style="font-size:13px;margin-top:6px">لمّ صاحبك .. شورت، فيديو، خواطر، لايف وهدايا</div>
    </div>
    <div style="display:flex;background:rgba(255,255,255,.07);border-radius:999px;padding:4px">
      <button class="${S.authMode==='login'?'btn':''}" id="mLogin" style="flex:1;padding:9px 0;font-size:13px;border-radius:999px">تسجيل دخول</button>
      <button class="${S.authMode==='signup'?'btn':''}" id="mSignup" style="flex:1;padding:9px 0;font-size:13px;border-radius:999px">حساب جديد</button>
    </div>
    ${S.authMode==='signup'?`<div class="liveinput" style="padding:4px"><input id="aName" placeholder="اسمك (زي: إسلام هاني)" value="${esc(S.authName)}" style="padding:8px 12px"></div>`:''}
    <div class="liveinput" style="padding:4px"><input id="aHandle" placeholder="الهاندل (حروف إنجليزي زي: islam)" value="${esc(S.authHandle)}" style="padding:8px 12px"></div>
    <div class="liveinput" style="padding:4px"><input id="aPass" type="password" placeholder="كلمة السر" value="${esc(S.authPass)}" style="padding:8px 12px"></div>
    ${S.authErr?`<div style="color:#ff7a9c;font-size:12.5px;text-align:center">${esc(S.authErr)}</div>`:''}
    <button class="btn" id="doAuth" style="padding:13px 0;font-size:14.5px;text-align:center">${S.authMode==='login'?'ادخل لمّة':'اعمل حسابك'}</button>
    <div class="dim" style="font-size:11px;text-align:center;line-height:1.7">بياناتك بتتخزن على السيرفر ده بس. كلمة السر متخزنة مشفرة.</div>
  </div>`;

// ---------- الشاشات ----------
const R = {
  home: () => `
    <div class="appbar"><span style="display:flex;align-items:center;gap:8px"><span style="font-size:24px">🌊</span><span class="logo">لمّة</span></span><button class="wallet" data-go="gifts">🪙 ${(API.live?DEMO.user.coins:DEMO.user.coins).toLocaleString('ar-EG')}</button></div>
    <div class="feed">
      <div class="stories">${DEMO.stories.map(s=>`<div class="story"><span style="position:relative">${av(s.n[0],s.h[0],s.h[1],54,s.live?'#ff2d8f':'rgba(255,255,255,.18)')}${s.live?'<span class="livebadge">🔴 لايف</span>':''}</span><span class="sname">${s.n}</span></div>`).join('')}</div>
      <button class="livec" data-go="live">
        <div style="display:flex;align-items:center;gap:8px"><span class="livebadge">🔴 لايف مباشر</span><span style="font-size:12px;color:rgba(255,255,255,.85)">+2.4 ألف بيسمعوا</span></div>
        <b style="display:block;margin-top:6px;font-size:14px">لمّة الصعايدة الكبيرة</b>
        <span class="btn" style="display:inline-block;margin-top:8px">ادخل اللمّة</span>
      </button>
      ${API.live ? S.livePosts.map(p=>`<div class="card">
        <div class="rowhead">${avFor(p.author,40)}<div><b style="font-size:13px">${esc(p.author)}</b><div class="dim" style="font-size:11px">@${esc(p.handle)} · ${ago(p.at)}</div></div></div>
        <div class="caption" style="padding-top:10px"><b>${esc(p.author)}</b> ${esc(p.text)}</div>
        <div class="actions" style="padding-bottom:10px"><span>❤️ ${p.likes||0}</span><span>💬</span><span>↗️</span></div>
      </div>`).join('') : DEMO.posts.map(p=>`<div class="card">
        <div class="rowhead">${av(p.n[0],'#ff2d8f','#ff8f5e',40)}<div><b style="font-size:13px">${esc(p.n)}</b><div class="dim" style="font-size:11px">${p.u} · ${p.t}</div></div></div>
        <div class="photo" style="background:linear-gradient(140deg,${p.photo.join(',')})"><span class="tag">📷 صورة</span></div>
        <div class="actions"><span>❤️ ${p.likes}</span><span>💬 ${p.cm}</span><span>↗️ ${p.sh}</span></div>
        <div class="caption"><b>${esc(p.n)}</b> ${esc(p.x)}</div>
      </div>`).join('')}
      ${API.live && !S.livePosts.length?`<div class="dim" style="text-align:center;padding:30px;font-size:13px">لسه مفيش بوستات .. ابعت أول خاطرة من تاب خواطر ✍️</div>`:''}
    </div>`,
  short: () => `
    <div class="scr shortbg" style="position:absolute;inset:0">
      ${statusBar}
      <div class="toptabs"><span>متابَع</span><span class="on">لك</span></div>
      <div class="shortcenter"><div class="shortbox">🎬</div></div>
      <div class="rail">
        <button class="railitem" id="likeBtn"><span style="font-size:26px">${S.liked?'❤️':'🤍'}</span><span>${S.liked?'125 ألف':'124 ألف'}</span></button>
        <span class="railitem"><span style="font-size:26px">💬</span><span>3.2 ألف</span></span>
        <span class="railitem"><span style="font-size:26px">↗️</span><span>مشاركة</span></span>
        <button class="railitem" data-go="gifts"><span style="font-size:26px">🎁</span><span>هدايا</span></button>
      </div>
      <div class="shortmeta">
        <div style="display:flex;align-items:center;gap:9px">${av('س','#ff2d8f','#ff8f5e',44)}<b>سارة_ونس</b>
          <button class="btn ${S.followed?'ghost':''}" id="followBtn" style="padding:5px 14px;font-size:11.5px">${S.followed?'بتابعه':'تابع'}</button></div>
        <div style="font-size:12.5px;line-height:1.7;margin-top:8px;color:rgba(255,255,255,.92)">أجمد حاجة في لمّة إنك تقدر تعمل لايف وتلم ناس من كل المحافظات في ثانية .. جربوا الليلة</div>
        <div style="display:flex;align-items:center;gap:7px;margin-top:9px;font-size:11.5px;color:rgba(255,255,255,.8)">🎵 أغنية ترند - ونس الليل</div>
      </div>
      <div class="progress"><div style="width:42%"></div></div>
    </div>`,
  watch: () => `
    <div class="appbar"><span class="logo" style="font-size:20px">لمّة فيديو</span><button class="wallet" data-go="gifts">🪙 ${DEMO.user.coins.toLocaleString('ar-EG')}</button></div>
    <div class="feed" style="padding-bottom:16px">
      <div class="player" style="background:linear-gradient(140deg,${DEMO.videos.find(v=>v.t===S.vid)?.h.join(',')||DEMO.videos[0].h.join(',')})"><button class="playbtn">▶</button></div>
      <div style="padding:12px 16px 4px"><b style="font-size:14.5px;line-height:1.6">${esc(S.vid||DEMO.videos[0].t)}</b>
        <div class="dim" style="font-size:12px;margin-top:4px">${esc(DEMO.videos.find(v=>v.t===S.vid)?.v||DEMO.videos[0].v)}</div></div>
      <div class="chips"><span class="chip">❤️ 89 ألف</span><span class="chip">💬 6.1 ألف</span><span class="chip">↗️ شارك</span><button class="chip" data-go="gifts">🎁 هدايا</button></div>
      <div class="dim" style="padding:10px 16px 4px;font-size:12.5px;font-weight:700">اللي بعده</div>
      ${DEMO.videos.filter(v=>v.t!==(S.vid||DEMO.videos[0].t)).map(v=>`<button class="next" data-vid="${esc(v.t)}">
        <span class="thumb" style="background:linear-gradient(140deg,${v.h.join(',')})">▶</span>
        <span style="flex:1;text-align:start"><b style="font-size:12.5px;line-height:1.5;display:block">${esc(v.t)}</b><span class="dim" style="font-size:11px">${esc(v.ch)} · ${esc(v.v)}</span></span>
      </button>`).join('')}
    </div>`,
  threads: () => {
    const list = API.live
      ? S.liveThreads.map(t=>({n:t.author,u:'@'+t.handle,t:ago(t.at),x:t.text,l:String(t.likes||0),r:'0',c:'0'}))
      : S.demoThreads;
    return `
    <div class="appbar"><span style="display:flex;align-items:center;gap:8px">✏️<span class="logo" style="font-size:20px">خواطر لمّة</span></span><span style="font-size:20px">🔍</span></div>
    <div class="composer">${avFor(me().name,42)}
      <input id="threadDraft" placeholder="اكتب خاطرتك…" value="${esc(S.draft)}" style="flex:1">
      <button class="btn" id="postThread">انشر</button></div>
    <div class="feed">
      ${list.map(t=>`<div class="post">${avFor(t.n,44)}
        <div style="flex:1"><div style="display:flex;gap:6px;align-items:baseline"><b style="font-size:13px">${esc(t.n)}</b><span class="dim" style="font-size:11px">${t.u} · ${t.t}</span></div>
        <div style="font-size:13px;line-height:1.7;margin-top:3px">${esc(t.x)}</div>
        <div class="actions" style="padding:8px 0 0"><span>❤️ ${t.l}</span><span>🔁 ${t.r}</span><span>💬 ${t.c}</span></div></div>
      </div>`).join('') || '<div class="dim" style="text-align:center;padding:30px;font-size:13px">مفيش خواطر لسه</div>'}
    </div>`;
  },
  live: () => `
    <div class="scr livebg" style="position:absolute;inset:0">
      ${statusBar}
      <div class="livetop">
        <span class="host">${av('س','#ff2d8f','#ff8f5e',30)}<span style="font-size:12px;font-weight:700">سارة_ونس</span><span class="livebadge">🔴 لايف</span></span>
        <button class="backbtn" data-go="home" style="font-size:18px">✕</button>
      </div>
      <div class="livecen"><div class="livecircle">🎤</div></div>
      <div style="position:absolute;top:120px;left:34px;font-size:22px;display:flex;flex-direction:column;gap:12px">❤️ 💛 🧡</div>
      ${S.giftSent?`<div class="toast" style="position:absolute;top:364px;left:14px;transform:none">🌹 أنت بعت وردة <b>x1</b></div>`:''}
      <div class="comments">${S.liveComments.map(c=>`<div class="comment">${avFor(c.n,28)}<span style="font-size:12px;line-height:1.6"><b>${esc(c.n)}</b> ${esc(c.x)}</span></div>`).join('')}</div>
      <div class="livebar">
        <input class="liveinput" id="liveDraft" placeholder="اكتب تعليق…" value="${esc(S.liveDraft)}" style="flex:1">
        <button class="roundbtn" data-go="gifts" style="background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.14);font-size:20px">🎁</button>
        <button class="roundbtn" id="sendLive" style="background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.14);font-size:18px">➤</button>
      </div>
    </div>`,
  gifts: () => `
    <div class="appbar"><span class="logo" style="font-size:20px">متجر الهدايا</span><span class="wallet">🪙 ${DEMO.user.coins.toLocaleString('ar-EG')}</span></div>
    <div class="note">🎁<span style="font-size:12px;line-height:1.6">اختار هدية وابعتها في لايف سارة_ونس</span></div>
    <div class="grid">${DEMO.gifts.map((g,i)=>`<button class="gift ${S.gift===i?'on':''}" data-gift="${i}">
      <span class="gifticon" style="background:${g.c}22">${g.ic}</span><b style="font-size:11.5px">${g.n}</b><span class="dim" style="font-size:10.5px">🪙 ${g.p}</span></button>`).join('')}</div>
    <div class="sendbar">
      <span style="flex:1;font-size:12.5px">${S.gift===null?'اختار هدية الأول':`هتبعت <b>${DEMO.gifts[S.gift].n}</b> بـ ${DEMO.gifts[S.gift].p} كوينز`}</span>
      <button class="btn" id="sendGift" ${S.gift===null?'disabled style="opacity:.5"':''}>ابعت الهدية 🎁</button>
    </div>`,
  chat: () => S.chat ? R.convo() : (API.live ? `
    <div class="appbar"><span class="logo" style="font-size:20px">الدردشة</span><span style="font-size:20px">✏️</span></div>
    <div class="composer" style="border-bottom:1px solid rgba(255,255,255,.08)">
      <input id="newChatHandle" placeholder="ابدأ شات مع هاندل (زي: sara)" value="${esc(S.newChatHandle)}" style="flex:1">
      <button class="btn" id="startChat">افتح</button></div>
    <div class="feed">
      ${S.liveChats.map(c=>{const[a,b]=hue(c.handle);return `<button class="chatrow" data-chat="${esc(c.handle)}">
        <span style="position:relative">${av(c.name.trim()[0]||'؟',a,b,50)}</span>
        <span style="flex:1;text-align:start"><b style="font-size:14px;display:block">${esc(c.name)}</b><span class="dim" style="font-size:12px">${esc(c.last)}</span></span>
        <span class="dim" style="font-size:10.5px">${ago(c.at)}</span>
      </button>`;}).join('') || '<div class="dim" style="text-align:center;padding:30px;font-size:13px;line-height:1.8">مفيش شاتات لسه.<br>اكتب هاندل حد فوق (اعمل حساب تاني من موبايل تاني وجرّب)</div>'}
    </div>` : `
    <div class="appbar"><span class="logo" style="font-size:20px">الدردشة</span><span style="font-size:20px">✏️</span></div>
    <div style="padding:4px 16px 10px"><div class="liveinput" style="display:flex;align-items:center;gap:8px;font-size:13px;color:rgba(255,255,255,.45)">🔍 دوّر في الشاتات…</div></div>
    <div class="feed">
      ${DEMO.chats.map(c=>`<button class="chatrow" data-chat="${c.id}">
        <span style="position:relative">${av(c.n[0],c.h[0],c.h[1],50)}${c.on?'<span class="ondot"></span>':''}</span>
        <span style="flex:1;text-align:start"><b style="font-size:14px;display:block">${esc(c.n)}</b><span class="dim" style="font-size:12px">${esc(c.m)}</span></span>
        <span style="display:flex;flex-direction:column;align-items:flex-end;gap:5px"><span class="dim" style="font-size:10.5px">${c.t}</span>
        ${c.u?`<span style="background:#ff2d8f;border-radius:999px;min-width:19px;height:19px;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:800">${c.u}</span>`:''}</span>
      </button>`).join('')}
    </div>`),
  convo: () => {
    if (API.live) {
      const [a,b] = hue(S.chat);
      return `
      <div class="appbar">
        <span style="display:flex;align-items:center;gap:9px"><button class="backbtn" id="backChat" style="font-size:18px">→</button>${av((S.chat||'؟')[0],a,b,38)}
          <span><b style="font-size:13.5px">${esc(S.chat)}@</b></span></span>
        <span style="font-size:20px">📹</span>
      </div>
      <div class="feed" style="padding:8px 16px 86px;display:flex;flex-direction:column;gap:8px">
        ${S.liveMsgs.map(m=>`<div class="bubble ${m.from===API.user.handle?'me':''}">${esc(m.text)}</div>`).join('') || '<div class="dim" style="text-align:center;font-size:12.5px;padding:20px">ابدأ الكلام 👋</div>'}
      </div>
      <div class="livebar">
        <input class="liveinput" id="msgDraft" placeholder="اكتب رسالة…" style="flex:1">
        <button class="roundbtn" id="sendMsg" style="background:linear-gradient(135deg,#ff2d8f,#a855f7);font-size:18px">➤</button>
      </div>`;
    }
    const c = DEMO.chats.find(x=>x.id===S.chat);
    const msgs = S.convo[S.chat] || (S.convo[S.chat] = [...(DEMO.msgs[S.chat]||[{me:false,x:c.m}])]);
    return `
    <div class="appbar">
      <span style="display:flex;align-items:center;gap:9px"><button class="backbtn" id="backChat" style="font-size:18px">→</button>${av(c.n[0],c.h[0],c.h[1],38)}
        <span><b style="font-size:13.5px">${esc(c.n)}</b><div class="dim" style="font-size:10.5px">${c.on?'متصل دلوقتي':'كان متصل من ساعة'}</div></span></span>
      <span style="font-size:20px">📹</span>
    </div>
    <div class="feed" style="padding:8px 16px 86px;display:flex;flex-direction:column;gap:8px">
      ${msgs.map(m=>`<div class="bubble ${m.me?'me':''}">${esc(m.x)}</div>`).join('')}
    </div>
    <div class="livebar">
      <input class="liveinput" id="msgDraft" placeholder="اكتب رسالة…" style="flex:1">
      <button class="roundbtn" id="sendMsg" style="background:linear-gradient(135deg,#ff2d8f,#a855f7);font-size:18px">➤</button>
    </div>`;
  },
  profile: () => S.settings ? R.settings() : `
    <div class="appbar"><span style="font-weight:800;font-size:16px">${esc(me().handle)}@</span><button class="backbtn" id="openSettings" style="font-size:22px">⚙️</button></div>
    <div class="feed">
      <div style="display:flex;flex-direction:column;align-items:center;padding-top:8px">
        ${avFor(me().name,92,'#ff2d8f')}
        <b style="font-size:17px;margin-top:10px">${esc(me().name)}</b>
        <span class="dim" style="font-size:12.5px">${esc(me().handle)}@ · القاهرة</span>
        <div style="display:flex;gap:30px;margin-top:14px">
          <span style="text-align:center"><b style="font-size:15px;display:block">342</b><span class="dim" style="font-size:11.5px">بتابع</span></span>
          <span style="text-align:center"><b style="font-size:15px;display:block">45 ألف</b><span class="dim" style="font-size:11.5px">متابع</span></span>
          <span style="text-align:center"><b style="font-size:15px;display:block">890 ألف</b><span class="dim" style="font-size:11.5px">لايك</span></span>
        </div>
        <div style="display:flex;gap:10px;margin-top:14px"><span class="btn">تعديل الملف</span><span class="btn ghost">مشاركة الملف</span></div>
        <div style="font-size:12.5px;margin-top:12px;color:rgba(255,255,255,.75);text-align:center;padding:0 30px">بصوّر اللمّات والونس .. تابعني في اللايف كل خميس</div>
        <button class="btn gold" style="margin-top:12px" data-go="gifts">🎁 المحفظة: ١٬٢٥٠ كوينز</button>
      </div>
      <div class="ptabs">
        <button class="${S.ptab==='vids'?'on':''}" data-ptab="vids">🎬 فيديوهاتي</button>
        <button class="${S.ptab==='likes'?'on':''}" data-ptab="likes">❤️ اللي عملتله لايك</button>
      </div>
      <div class="pgrid">${DEMO.profileVids.map(v=>`<div class="pthumb" style="background:linear-gradient(140deg,${v[0]},${v[1]});opacity:${S.ptab==='vids'?1:.35}"><span class="pviews">▶ ${v[2]}</span></div>`).join('')}</div>
    </div>`,
  settings: () => `
    <div class="appbar"><span style="display:flex;align-items:center;gap:8px"><button class="backbtn" id="closeSettings" style="font-size:18px">→</button><span class="logo" style="font-size:20px">الإعدادات والخصوصية</span></span><span></span></div>
    <div class="feed">
      <div class="card" style="padding:14px;display:flex;align-items:center;gap:12px">
        ${avFor(me().name,56)}
        <div style="flex:1"><b style="font-size:15px">${esc(me().name)}</b><div class="dim" style="font-size:11.5px">${esc(me().handle)}@ · 1,250 كوينز</div></div>
        <span class="btn" style="font-size:11.5px;padding:7px 14px">عدّل الملف</span>
      </div>
      <b class="dim" style="display:block;padding:4px 16px 8px;font-size:13px">الحساب</b>
      <div style="margin:0 16px 12px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.10);border-radius:18px;overflow:hidden">
        <button class="setrow"><span class="seticon">👤</span><span style="flex:1;text-align:start;font-size:13.5px;font-weight:700">الملف الشخصي</span><span class="dim">‹</span></button>
        <div class="setrow"><span class="seticon">🔔</span><span style="flex:1;font-size:13.5px;font-weight:700">الإشعارات</span><span class="toggle ${S.notif?'on':''}" id="tgNotif"><span></span></span></div>
        <div class="setrow"><span class="seticon">🔒</span><span style="flex:1;font-size:13.5px;font-weight:700">حساب خاص</span><span class="toggle ${S.priv?'on':''}" id="tgPriv"><span></span></span></div>
        <button class="setrow" data-go="gifts"><span class="seticon">🎁</span><span style="flex:1;text-align:start;font-size:13.5px;font-weight:700">المحفظة والهدايا</span><span class="dim">‹</span></button>
      </div>
      <b class="dim" style="display:block;padding:4px 16px 8px;font-size:13px">عام</b>
      <div style="margin:0 16px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.10);border-radius:18px;overflow:hidden">
        <button class="setrow"><span class="seticon">💬</span><span style="flex:1;text-align:start;font-size:13.5px;font-weight:700">الدعم والمساعدة</span><span class="dim">‹</span></button>
        ${API.live?`<button class="setrow" id="doLogout"><span class="seticon">🚪</span><span style="flex:1;text-align:start;font-size:13.5px;font-weight:700">تسجيل الخروج (${esc(me().handle)}@)</span><span class="dim">‹</span></button>`
        :`<button class="setrow"><span class="seticon">🚪</span><span style="flex:1;text-align:start;font-size:13.5px;font-weight:700">تسجيل الخروج</span><span class="dim">‹</span></button>`}
      </div>
      ${API.live?'<div class="dim" style="text-align:center;font-size:11px;padding:14px">متصل بالسيرفر · بياناتك محفوظة</div>':'<div class="dim" style="text-align:center;font-size:11px;padding:14px">وضع العرض التجريبي · شغّل server.js عشان الحسابات الحقيقية</div>'}
    </div>`,
};

// ---------- الرسم ----------
function render() {
  if (API.live && !API.user) { $app.innerHTML = `<div class="scr">${authScreen()}</div>`; bindAuth(); return; }
  const noTab = S.tab==='live' || S.tab==='short';
  $app.innerHTML = `<div class="scr">${R[S.tab]()}</div>${noTab?'':tabBar()}`;
  bind();
}
function bindAuth() {
  const ml=$app.querySelector('#mLogin'), ms=$app.querySelector('#mSignup');
  if(ml) ml.onclick=()=>{S.authMode='login';S.authErr='';render();};
  if(ms) ms.onclick=()=>{S.authMode='signup';S.authErr='';render();};
  const nh=$app.querySelector('#aHandle'), np=$app.querySelector('#aPass'), nn=$app.querySelector('#aName');
  if(nh) nh.oninput=e=>S.authHandle=e.target.value;
  if(np) np.oninput=e=>S.authPass=e.target.value;
  if(nn) nn.oninput=e=>S.authName=e.target.value;
  const go=async()=>{
    S.authErr='';
    try {
      if (S.authMode==='signup') await API.signup(S.authName.trim(), S.authHandle.trim(), S.authPass);
      else await API.login(S.authHandle.trim(), S.authPass);
      await loadLive(); S.tab='home'; render(); toastEl(`أهلًا ${API.user.name} 👋`);
    } catch(e){ S.authErr=e.data?.error||'حصل خطأ، جرب تاني'; render(); }
  };
  $app.querySelector('#doAuth').onclick=go;
  if(np) np.onkeydown=e=>{if(e.key==='Enter')go();};
}
function bind() {
  $app.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { S.tab=b.dataset.go; S.chat=null; S.settings=false; location.hash='#/'+S.tab; render(); });
  $app.querySelectorAll('[data-chat]').forEach(b => b.onclick = async () => { S.chat=b.dataset.chat; if(API.live){ try{S.liveMsgs=await API.call('GET','/chat?with='+encodeURIComponent(S.chat));}catch{S.liveMsgs=[];} } render(); });
  $app.querySelectorAll('[data-gift]').forEach(b => b.onclick = () => { S.gift=+b.dataset.gift; render(); });
  $app.querySelectorAll('[data-ptab]').forEach(b => b.onclick = () => { S.ptab=b.dataset.ptab; render(); });
  $app.querySelectorAll('[data-vid]').forEach(b => b.onclick = () => { S.vid=b.dataset.vid; render(); });
  const like=$app.querySelector('#likeBtn'); if(like) like.onclick=()=>{S.liked=!S.liked;render();};
  const fol=$app.querySelector('#followBtn'); if(fol) fol.onclick=()=>{S.followed=!S.followed;render();};
  const nch=$app.querySelector('#newChatHandle'); if(nch){ nch.oninput=e=>S.newChatHandle=e.target.value;
    $app.querySelector('#startChat').onclick=async()=>{ const h=S.newChatHandle.trim(); if(!h)return;
      S.chat=h; S.newChatHandle=''; try{S.liveMsgs=await API.call('GET','/chat?with='+encodeURIComponent(h));render();}
      catch(e){ S.chat=null; render(); toastEl(e.data?.error||'الهاندل ده مش موجود'); } }; }
  const td=$app.querySelector('#threadDraft'); if(td){ td.oninput=e=>S.draft=e.target.value;
    $app.querySelector('#postThread').onclick=async()=>{ if(!S.draft.trim())return;
      if(API.live){ try{ await API.call('POST','/threads',{text:S.draft.trim()}); S.liveThreads=await API.call('GET','/threads'); }catch(e){ toastEl(e.data?.error||'مشكلة في النشر'); } }
      else S.demoThreads=[{n:'إسلام',u:'@islam',t:'دلوقتي',x:S.draft.trim(),l:'0',r:'0',c:'0'},...S.demoThreads];
      S.draft=''; render(); toastEl('اتنشرت خاطرتك ✍️'); }; }
  const sg=$app.querySelector('#sendGift'); if(sg) sg.onclick=()=>{ if(S.gift===null)return; const g=DEMO.gifts[S.gift];
    DEMO.user.coins=Math.max(0,DEMO.user.coins-g.p); S.giftSent=true; S.gift=null; render(); toastEl(`بعت ${g.n} 🎁`); };
  const ld=$app.querySelector('#liveDraft'); if(ld){ ld.oninput=e=>S.liveDraft=e.target.value;
    $app.querySelector('#sendLive').onclick=()=>{ if(!S.liveDraft.trim())return; S.liveComments.push({n:me().name,x:S.liveDraft.trim()}); S.liveDraft=''; render(); }; }
  const md=$app.querySelector('#msgDraft'); if(md){ const send=async()=>{ const t=md.value.trim(); if(!t)return;
      if(API.live){ try{ await API.call('POST','/chat',{with:S.chat,text:t}); S.liveMsgs=await API.call('GET','/chat?with='+encodeURIComponent(S.chat)); }catch(e){ toastEl(e.data?.error||'الرسالة ماتبعتتش'); } }
      else S.convo[S.chat].push({me:true,x:t});
      render(); };
    md.onkeydown=e=>{if(e.key==='Enter')send();}; $app.querySelector('#sendMsg').onclick=send; }
  const bc=$app.querySelector('#backChat'); if(bc) bc.onclick=async()=>{S.chat=null; if(API.live){try{S.liveChats=await API.call('GET','/chats');}catch{}} render();};
  const os=$app.querySelector('#openSettings'); if(os) os.onclick=()=>{S.settings=true;render();};
  const cs=$app.querySelector('#closeSettings'); if(cs) cs.onclick=()=>{S.settings=false;render();};
  const tn=$app.querySelector('#tgNotif'); if(tn) tn.onclick=()=>{S.notif=!S.notif;render();};
  const tp=$app.querySelector('#tgPriv'); if(tp) tp.onclick=()=>{S.priv=!S.priv;render();};
  const lo=$app.querySelector('#doLogout'); if(lo) lo.onclick=()=>{API.logout();S.settings=false;S.tab='home';render();};
}
window.addEventListener('hashchange',()=>{ const t=location.hash.replace('#/',''); if(R[t]){S.tab=t;S.chat=null;S.settings=false;render();} });

// ---------- تشغيل ----------
(async () => {
  const state = await API.detect();
  if (state === 'authed') await loadLive();
  const startTab = location.hash.replace('#/',''); if (R[startTab]) S.tab = startTab;
  render();
  if (API.live && API.user) setInterval(async () => {   // تحديث هادي للرسايل المفتوحة
    if (S.chat) { try { S.liveMsgs = await API.call('GET','/chat?with='+encodeURIComponent(S.chat)); if(S.tab==='chat') render(); } catch {} }
  }, 5000);
})();
