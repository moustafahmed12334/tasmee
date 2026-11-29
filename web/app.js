import { norm, align, alignLive, score, TJ, tajweedWords, stripBism } from './core.js';
const MODEL = 'nael239/tasme3-whisper-base-ar-quran-web';
const $ = (s) => document.querySelector(s);
const app = $('#app');
const ls = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const A2 = (n) => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const today = () => { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 864e5); };
const pad3 = (n) => String(n).padStart(3, '0');
const INT = [1, 3, 7, 14, 30];
const RECITERS = { Alafasy_128kbps: 'مشاري العفاسي', Husary_128kbps: 'محمود خليل الحصري', Minshawy_Murattal_128kbps: 'محمد صديق المنشاوي', Abdul_Basit_Murattal_192kbps: 'عبد الباسط عبد الصمد' };
const sname = (n) => S.surahs.find(s => s.n == n).name.replace(/^سورة /, '');
const KIDS = [112, 113, 114, 108, 103, 110, 109, 111];
if (ls.get('kids', false)) document.body.classList.add('kids');


const S = { surahs: null, surah: ls.get('surah', 1), from: ls.get('from', 1), to: ls.get('to', 4), hide: ls.get('hide', false),
  model: { state: 'idle', pct: 0 }, asr: null, ayahs: [], list: null, rec: null, result: null };

// ---------- data ----------
async function getJSON(url) { for (let i = 0; i < 4; i++) { try { const r = await fetch(url); if (r.ok) { const j = await r.json(); if (j.data) return j.data; } } catch {} await new Promise(r => setTimeout(r, 700 * (i + 1))); } throw new Error('تعذر تحميل البيانات، تأكد من الإنترنت'); }
async function loadSurahs() { if (S.surahs) return; S.surahs = ls.get('surahs3', null) || (await getJSON('https://api.alquran.cloud/v1/surah')).map(s => ({ n: s.number, name: s.name.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, ''), c: s.numberOfAyahs })); ls.set('surahs3', S.surahs); }
async function loadSurah(n) {
  let d = ls.get('s' + n, null);
  if (!d) {
    const [u, t] = await getJSON(`https://api.alquran.cloud/v1/surah/${n}/editions/quran-uthmani,quran-tajweed`);
    d = u.ayahs.map((a, i) => {
      let uw = a.text.split(/\s+/).filter(x => norm(x)).map(plain => ({ plain }));
      let tw = tajweedWords(t.ayahs[i].text);
      uw = stripBism(uw, n, a.numberInSurah); tw = stripBism(tw, n, a.numberInSurah);
      const ok = uw.length === tw.length;
      return { n: a.numberInSurah, w: uw.map((w, k) => ({ t: w.plain, r: ok ? tw[k].rules : [] })) };
    });
    ls.set('s' + n, d);
  }
  return d;
}

// ---------- model ----------
async function ensureModel() {
  if (S.asr) return S.asr;
  if (S.model.state === 'loading') return S.modelP;
  S.model = { state: 'loading', pct: 0 };
  S.modelP = new Promise((resolve, reject) => {
    const w = new Worker('worker.js', { type: 'module' }); const files = {}; const pend = new Map(); let nid = 1;
    w.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'progress') { const p = m.p; if (p.file && (p.loaded || p.total)) { const est = /decoder/.test(p.file) ? 80e6 : /encoder/.test(p.file) ? 23e6 : 1e6; files[p.file] = [p.loaded || 0, Math.max(p.total || est, p.loaded || 0)]; const L = Object.values(files); const tot = Math.max(L.reduce((a, b) => a + b[1], 0), 104e6); S.model.pct = Math.min(99, Math.round(100 * L.reduce((a, b) => a + b[0], 0) / tot)); paintModel(); } }
      else if (m.type === 'ready') { S.asr = (pcm) => new Promise((res, rej) => { const id = nid++; pend.set(id, [res, rej]); w.postMessage({ type: 'run', id, pcm }, [pcm.buffer]); }); S.model = { state: 'ready', pct: 100 }; paintModel(); resolve(S.asr); if (tjOn()) ensureTajweed().catch(() => {}); }
      else if (m.type === 'result') { pend.get(m.id)?.[0]({ text: m.text }); pend.delete(m.id); }
      else if (m.type === 'error') { if (m.id && pend.has(m.id)) { pend.get(m.id)[1](new Error(m.message)); pend.delete(m.id); } else { S.model = { state: 'error', pct: 0, msg: m.message }; paintModel(); reject(new Error(m.message)); } }
    };
    w.onerror = (e) => { S.model = { state: 'error', pct: 0, msg: e.message || 'worker error' }; paintModel(); reject(new Error(e.message)); };
    w.postMessage({ type: 'init', model: MODEL });
  });
  return S.modelP;
}
const QML_AR = 'هذا المعلّم القرآني نموذج ذكاء اصطناعي قد يخطئ؛ فهو للإعانة فقط ولا يُعتمد عليه، وليس بديلاً عن معلّمٍ مُتقِنٍ مُجاز؛ لأنّ القرآن لا يُؤخذ إلا بالمشافهة.';
const QML_EN = 'This Quranic Teacher is an artificial-intelligence model that may make mistakes. It is intended for assistance only and must not be relied upon. It is not a replacement for a proficient, authorized teacher, because the Quran is only received through oral transmission (mushafahah).';
S.tj = { state: 'idle', pct: 0 };
async function ensureTajweed() {
  if (S.tjAsr) return S.tjAsr;
  if (S.tj.state === 'loading') return S.tjP;
  S.tj = { state: 'loading', pct: 0 };
  S.tjP = new Promise((resolve, reject) => {
    const w = new Worker('tajweed.js', { type: 'module' }); const pend = new Map(); let nid = 1;
    w.onmessage = (e) => { const m = e.data;
      if (m.type === 'progress') { S.tj.pct = m.pct; paintModel(); }
      else if (m.type === 'ready') { S.tjAsr = (pcm, words) => new Promise((res, rej) => { const id = nid++; pend.set(id, [res, rej]); w.postMessage({ type: 'run', id, pcm, words, lvl: LVL() }, [pcm.buffer]); }); S.tjResync = (pcm, words, cur) => new Promise((res, rej) => { const id = nid++; pend.set(id, [res, rej]); w.postMessage({ type: 'resync', id, pcm, words, cur }, [pcm.buffer]); }); S.tjStream = (pcm, words, final, ctx) => new Promise((res, rej) => { const id = nid++; pend.set(id, [res, rej]); w.postMessage({ type: 'stream', id, pcm, words, final, ctx, lvl: LVL() }, [pcm.buffer]); }); S.tj = { state: 'ready', pct: 100 }; paintModel(); resolve(S.tjAsr); }
      else if (m.type === 'result') { pend.get(m.id)?.[0](m); pend.delete(m.id); }
      else if (m.type === 'error') { if (m.id && pend.has(m.id)) { pend.get(m.id)[1](new Error(m.message)); pend.delete(m.id); } else { S.tj = { state: 'error', pct: 0, msg: m.message }; paintModel(); reject(new Error(m.message)); } } };
    w.onerror = (e) => { S.tj = { state: 'error', pct: 0, msg: e.message || 'worker error' }; paintModel(); reject(new Error(e.message)); };
    w.postMessage({ type: 'init', parts: ['models/muaalem.part00', 'models/muaalem.part01'], ref: 'models/quran_reference.json.gz', vocab: 'models/vocab_official.json' });
  });
  return S.tjP;
}
const tjOn = () => ls.get('tj', true);
function tjErrText(m) {
  m = String(m || '');
  if (/missing/.test(m)) return 'ملف نموذج التجويد ناقص على الموبايل (' + m.replace('missing ', '').replace(/^.*\//, '') + '). لازم يتحمّل تاني.';
  if (/^ORT:\d+$|^\d+$|memory|alloc|abort|OOM/i.test(m)) return 'نموذج التجويد اتحمّل بس الموبايل ماقدرش يشغّله (غالبًا الذاكرة مش كفاية). التصحيح بالكلمات شغّال عادي من غيره. كود: ' + m;
  return 'نموذج التجويد مش شغال: ' + m;
}
function paintModel() {
  const el = $('#model'); if (!el) return; const m = S.model;
  el.innerHTML = m.state === 'ready' ? '<span style="color:var(--ok)">✓ النموذج جاهز</span>' : m.state === 'loading' ? `جاري تحميل نموذج التصحيح (مرة واحدة فقط)… ${A2(m.pct)}٪<div class="prog"><i style="width:${m.pct}%"></i></div>` : m.state === 'error' ? `<span style="color:var(--bad)">فشل تحميل النموذج: ${m.msg}</span> <button class="back" id="retryModel">إعادة المحاولة</button>` : '';
  const r = $('#retryModel'); if (r) r.onclick = () => { S.model.state = 'idle'; ensureModel(); };
  if (tjOn() && m.state === 'ready') { const t = S.tj; el.innerHTML += t.state === 'ready' ? '<br><span style="color:var(--ok)">✓ كشف التجويد من صوتك جاهز</span>' : t.state === 'loading' ? `<br>جاري تحميل نموذج التجويد (حوالي ١٢٠ ميجا، مرة واحدة)… ${A2(t.pct)}٪<div class="prog"><i style="width:${t.pct}%"></i></div>` : t.state === 'error' ? `<br><span style="color:var(--warn)">${tjErrText(t.msg)}</span> <button class="back" id="retryTj">إعادة المحاولة</button>${/missing/.test(String(t.msg)) && window.TasmeeNative ? ' <button class="back" id="redlTj">حمّل النماذج من الأول</button>' : ''}` : ''; const rt = $('#retryTj'); if (rt) rt.onclick = () => { S.tj = { state: 'idle', pct: 0 }; S.tjP = null; ensureTajweed().catch(() => {}); paintModel(); }; const rd = $('#redlTj'); if (rd) rd.onclick = () => { try { window.TasmeeNative.redownload(); } catch {} }; }
}

// ---------- home ----------
async function home() {
  await loadSurahs().catch(e => { app.innerHTML = `<div class="card">${e.message}</div>`; throw e; });
  const sr = S.surahs.find(s => s.n == S.surah); S.from = Math.min(S.from, sr.c); S.to = Math.max(S.from, Math.min(S.to, sr.c));
  const hist = ls.get('hist', []); const streak = calcStreak(hist);
  app.innerHTML = `
  <div class="top"><div class="brand">مُسمِّع</div><div class="streak">🔥 ${A2(streak)} ${streak == 1 ? 'يوم' : 'أيام'} متواصلة</div></div>
  <div id="extras"></div>
  <div class="card">
    <label class="lbl">السورة</label>
    <select id="sur">${S.surahs.map(s => `<option value="${s.n}" ${s.n == S.surah ? 'selected' : ''}>${A2(s.n)}. ${s.name.replace(/^سورة /, '')} (${A2(s.c)})</option>`).join('')}</select>
    <div class="row" style="margin-top:12px"><div><label class="lbl">من آية</label><input type="number" id="from" min="1" max="${sr.c}" value="${S.from}"></div><div><label class="lbl">إلى آية</label><input type="number" id="to" min="1" max="${sr.c}" value="${S.to}"></div></div>
    <div class="toggle" style="margin-top:10px"><span>إخفاء الآيات أثناء التسميع (اختبار حفظ)</span><div class="sw ${S.hide ? 'on' : ''}" id="hide"></div></div>
  </div>
  <div class="mic-wrap"><button class="mic" id="go" aria-label="ابدأ التسميع"><svg viewBox="0 0 24 24"><path d="M12 14a3 3 0 003-3V6a3 3 0 10-6 0v5a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 006 6.9V21h2v-3.1A7 7 0 0019 11h-2z"/></svg></button><div class="cap">اضغط للبدء</div></div>
  <div class="cap" id="model"></div>
  ${hist.length ? `<div class="card" style="margin-top:14px"><h3 style="font-size:16px;margin-bottom:6px;color:var(--gold2)">آخر المحاولات</h3>${hist.slice(0, 6).map(h => `<div class="hist"><span>${h.name} ${A2(h.a)}–${A2(h.b)}</span><span style="color:${h.score >= 85 ? 'var(--ok)' : h.score >= 60 ? 'var(--warn)' : 'var(--bad)'}">${A2(h.score)}٪</span></div>`).join('')}</div>` : ''}
  <div class="disc">مساعد للمراجعة فقط، مش بديل عن شيخ أو معلم. النتائج تقريبية. <button class="back" id="abt2" style="font-size:12px">تنبيه مهم</button></div>${navHTML('home')}`;
  navWire(); homeExtras(); $('#abt2').onclick = () => aboutScreen(false);
  $('#sur').onchange = (e) => { S.surah = +e.target.value; S.from = 1; S.to = Math.min(4, S.surahs.find(s => s.n == S.surah).c); save(); home(); };
  $('#from').onchange = (e) => { S.from = Math.max(1, +e.target.value || 1); if (S.to < S.from) S.to = S.from; save(); home(); };
  $('#to').onchange = (e) => { S.to = Math.max(S.from, +e.target.value || S.from); save(); home(); };
  $('#hide').onclick = () => { S.hide = !S.hide; save(); $('#hide').classList.toggle('on', S.hide); };
  $('#go').onclick = () => startSession({ surah: S.surah, only: null });
  paintModel(); ensureModel().catch(() => {});
}
function homeExtras() {
  const el = $('#extras'); if (!el) return; let h = '';
  const ch = ls.get('chal', null);
  if (ch) h += `<div class="card" style="border-color:var(--gold)"><b>🏆 تحدي من صاحبك</b><div class="cap" style="text-align:right;margin:6px 0">سورة ${ch.n} آية ${A2(ch.a)}–${A2(ch.b)}، درجته ${A2(ch.sc)}٪. تقدر تعدّيها؟</div><button class="btn" id="chGo">ابدأ التحدي</button><button class="back" id="chNo" style="margin-top:8px">تجاهل</button></div>`;
  const hist = ls.get('hist', []), rt = ls.get('remind', null);
  if (rt && !hist.some(x => x.day === new Date().toDateString())) { const [hh, mm] = rt.split(':'); const n = new Date(); if (n.getHours() * 60 + n.getMinutes() >= +hh * 60 + +mm) h += `<div class="card" style="border-color:var(--warn)">⏰ لسه ما سمّعتش النهاردة. وردك اليومي مستنيك.</div>`; }
  const pl = ls.get('plan', null); if (pl) { const t = planTasks(pl); h += `<div class="card" id="planCard" style="cursor:pointer"><b>📅 خطة النهاردة</b><div class="cap" style="text-align:right;margin-top:6px">${t.length ? `${A2(t.length)} مهام: ${t.map(x => x.type == 'new' ? 'حفظ جديد' : 'مراجعة').join('، ')}` : 'خلصت وردك النهاردة ✅'}</div></div>`; }
  if (S.kids()) h += `<div class="card"><b>🌟 سور قصيرة للأطفال</b><div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">${KIDS.map(n => `<button class="btn ghost kidbtn" data-s="${n}" style="width:auto;padding:10px 16px;margin:0">${sname(n)}</button>`).join('')}</div></div>`;
  el.innerHTML = h;
  const g = (id, f) => { const e = $(id); if (e) e.onclick = f; };
  g('#chGo', () => { S.surah = ch.s; S.from = ch.a; S.to = ch.b; save(); startSession({ surah: ch.s, from: ch.a, to: ch.b, task: { type: 'challenge', sc: ch.sc } }); });
  g('#chNo', () => { ls.set('chal', null); home(); }); g('#planCard', () => go('plan'));
  document.querySelectorAll('.kidbtn').forEach(b => b.onclick = () => { const n = +b.dataset.s; S.surah = n; S.from = 1; S.to = S.surahs.find(x => x.n == n).c; save(); startSession({ surah: n }); });
}
S.kids = () => ls.get('kids', false);
const LVL = () => ls.get('lvl', 2);
const LVLN = { 1: 'متساهل', 2: 'عادي', 3: 'متشدد' };
const LVLD = { 1: 'الكلمات بس: غلط أو ناقصة أو قفز، من غير ملاحظات نطق', 2: 'الكلمات + حرف اتنطق غلط أو ناقص + مد ناقص أو متغيّر', 3: 'كل ملاحظات النطق اللي التطبيق يقدر يكتشفها (حروف، حركات، حروف المد وأماكن القلقلة) بحساسية أعلى، وفيه احتمال تنبيهات غلط. مش بيقيس طول المد ولا الغنة' };
const tjFilter = (n) => { const l = LVL(); if (l === 1) return []; if (l === 3) return n; return n.filter(x => x.kind === 'letter' || x.kind === 'madd'); };
function lvlBar(id) { return `<div class="lvl" id="${id}">${[1, 2, 3].map(v => `<button class="lv ${LVL() === v ? 'on' : ''}" data-v="${v}">${LVLN[v]}</button>`).join('')}</div><div class="cap lvd" style="margin-top:4px">${LVLD[LVL()]}</div>`; }
function lvlWire(id, after) { document.querySelectorAll('#' + id + ' .lv').forEach(b => b.onclick = () => { ls.set('lvl', +b.dataset.v); document.querySelectorAll('#' + id + ' .lv').forEach(x => x.classList.toggle('on', x === b)); const d = b.parentElement.nextElementSibling; if (d) d.textContent = LVLD[LVL()]; if (after) after(); }); }
const save = () => { ls.set('surah', S.surah); ls.set('from', S.from); ls.set('to', S.to); ls.set('hide', S.hide); };
function calcStreak(h) { const days = new Set(h.map(x => x.day)); let n = 0; const d = new Date(); if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1); while (days.has(d.toDateString())) { n++; d.setDate(d.getDate() - 1); } return n; }

// ---------- session / recording ----------
async function startSession({ surah, only, from, to, task }) {
  stopAudio(); S.task = task || null; S.audioBlob = null;
  app.innerHTML = '<div class="card cap">جاري تحميل الآيات…</div>';
  const all = await loadSurah(surah);
  S.ayahs = all.filter(a => only ? only.includes(a.n) : (a.n >= (from ?? S.from) && a.n <= (to ?? S.to)));
  S.curSurah = surah; S.revealed = !S.hide; resetLive(); drawRecord('idle');
}
const ayahHTML = (marks, cursor) => { let g = 0; return S.ayahs.map((a, ai) => `<span class="ayah">${a.w.map((w, wi) => { const m = marks && marks[ai][wi]; const hid = !S.revealed && !m ? 'hidden-w' : ''; const cur = cursor === g++ ? 'cur' : ''; return `<span class="w ${m ? m.st : ''} ${hid} ${cur} ${m && m.tj && m.tj.length ? 'tjn' : ''}">${w.t}</span>`; }).join(' ')}<span class="num">${A2(a.n)}</span></span>`).join(' '); };
function drawRecord(state) {
  const sn = S.surahs.find(s => s.n == S.curSurah).name.replace(/^سورة /, '');
  app.innerHTML = `<div class="top"><button class="back" id="back">→ رجوع</button><div class="brand" style="font-size:18px">${sn}</div><span></span></div>
  <div class="card"><div class="ayahs" id="ay">${ayahHTML(S.live && S.live.marks, S.live && S.live.pos)}</div><div style="display:flex;justify-content:center;gap:18px;margin-top:6px">${S.hide ? '<button class="back" id="peek">👁 إظهار / إخفاء</button>' : ''}<button class="back" id="listen">🔊 استمع للشيخ</button></div></div>
  <canvas class="wave" id="wave" width="480" height="56"></canvas>
  <div class="feed" id="feed"></div>
  <div class="mic-wrap"><button class="mic ${state == 'rec' ? 'rec' : ''}" id="mic"><svg viewBox="0 0 24 24">${state == 'rec' ? '<rect x="6" y="6" width="12" height="12" rx="2"/>' : '<path d="M12 14a3 3 0 003-3V6a3 3 0 10-6 0v5a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 006 6.9V21h2v-3.1A7 7 0 0019 11h-2z"/>'}</svg></button><div class="cap" id="cap">${state == 'rec' ? 'بسمّع… اضغط للإنهاء' : 'اضغط على المايك وابدأ القراءة'}</div></div><div style="text-align:center;margin-top:8px"><button class="back" id="wmb"></button></div><div style="text-align:center;margin-top:8px"><div class="cap" style="margin-bottom:4px">مستوى التصحيح</div>${lvlBar("lvr")}</div><div class="cap" id="model"></div>`;
  $('#back').onclick = () => { stopStream(); stopAudio(); home(); };
  $('#listen').onclick = () => (S.audio ? stopAudio() : playAyahs());
  const pk = $('#peek'); if (pk) pk.onclick = () => { S.revealed = !S.revealed; paintLive(); };
  $('#mic').onclick = () => (state == 'rec' ? stopRec() : startRec());
  lvlWire('lvr'); const wmb = $('#wmb'); const wmPaint = () => { wmb.textContent = ls.get('wm', false) ? '⚡ وضع الكلمة الفورية: شغّال (اضغط للتبديل لوضع الجملة)' : '🗣 وضع الجملة (اضغط لتجرب الكلمة الفورية ⚡)'; }; wmPaint(); wmb.style.display = state == 'rec' ? 'none' : ''; wmb.onclick = () => { const on = !ls.get('wm', false); ls.set('wm', on); if (on) { ls.set('tj', true); ensureTajweed().catch(() => {}); } wmPaint(); };
  paintModel(); if (S.model.state !== 'ready') ensureModel().catch(() => {});
}

function resetLive() {
  const flat = S.ayahs.flatMap((a, ai) => a.w.map((w, wi) => ({ ai, wi, t: w.t })));
  S.live = { flat, marks: S.ayahs.map(a => a.w.map(() => null)), pos: 0, heard: [], queue: Promise.resolve(), pending: 0 };
}
function feedAdd(kind, html) { const L = S.live; if (!L) return; (L.feed = L.feed || []).push({ kind, html }); paintFeed(); if (kind === 'bad') { try { navigator.vibrate && navigator.vibrate(60); } catch {} } }
function paintFeed() { const el = $('#feed'); if (!el || !S.live) return; const f = (S.live.feed || []).slice(-4); el.innerHTML = f.map(x => `<div class="fi ${x.kind}">${x.html}</div>`).join(''); }
function paintLive() { const el = $('#ay'); if (el) el.innerHTML = ayahHTML(S.live.marks, S.live.pos); const c = el && el.querySelector('.cur'); if (c) c.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
function pushSegment(pcm) {
  const L = S.live; L.pending++; paintStatus();
  const pcmTj = tjOn() && S.tjAsr ? pcm.slice() : null;
  L.queue = L.queue.then(async () => {
    try {
      if (L.paused) return;
      const asr = await ensureModel();
      const out = await asr(pcm);
      const heard = (out.text || '').trim(); console.log('[seg]', heard); if (heard) L.heard.push(heard);
      const win0 = L.flat.slice(L.pos, L.pos + Math.max(12, heard.split(/\s+/).length * 2 + 6));
      const hw = heard.split(/\s+/).filter(Boolean); let al = alignLive(win0.map(f => f.t), hw); let base = L.pos;
      const goodN = (mk) => mk.filter(m => m.st === 'ok' || m.st === 'close').length;
      if (hw.length >= 3 && goodN(al.marks) < 0.4 * hw.length) {
        let bs = -1, bg = 0, bal = null;
        for (let s = 0; s < L.flat.length; s++) { if (Math.abs(s - L.pos) <= 3) continue; const w2 = L.flat.slice(s, s + hw.length + 4); const x = alignLive(w2.map(f => f.t), hw); const g = goodN(x.marks) - (x.marks[0] && x.marks[0].st === 'missing' ? 0.5 : 0); if (g > bg) { bg = g; bs = s; bal = x; } }
        if (bs >= 0 && bg >= Math.max(3, 0.7 * hw.length) && bg > goodN(al.marks) + 2) {
          const kd = bs > L.pos ? 'skip' : 'back'; const ch = await askJump(kd, kd === 'skip' ? skipMsg(L.pos, bs) : backMsg(bs), false);
          if (ch === 'back') return;
          if (bs > L.pos) { for (let k = L.pos; k < bs; k++) { const f = L.flat[k]; if (!L.marks[f.ai][f.wi]) L.marks[f.ai][f.wi] = { st: 'missing' }; } }
          L.pos = bs; base = bs; al = bal;
        }
      }
      const { marks, consumed } = al;
      { const run = skipRun(marks.map(x => x.st === 'missing'), base);
        if (run) { const ch = await askJump('skip', skipMsg(base + run[0], base + run[1] + 1), false); if (ch === 'back') return; } }
      const win = L.flat.slice(base, base + Math.max(12, hw.length * 2 + 6));
      marks.forEach((m, k) => { const f = win[k]; L.marks[f.ai][f.wi] = m; });
      marks.forEach((m, k) => { const f = win[k]; if (m.st === 'wrong') feedAdd('bad', `✖ غلط في «${S.ayahs[f.ai].w[f.wi].t}»${m.heard ? ` — سمعتك «${m.heard}»` : ''}`); else if (m.st === 'missing') feedAdd('warn', `⚠️ فاتتك «${S.ayahs[f.ai].w[f.wi].t}»`); });
      if (pcmTj && consumed) {
        const words = win.slice(0, consumed).map((f, k) => ({ id: f.ai + ':' + f.wi, k: S.curSurah + ':' + S.ayahs[f.ai].n, w: f.wi, n: S.ayahs[f.ai].w.length }));
        L.tjPend = (L.tjPend || 0) + 1;
        L.tjQueue = (L.tjQueue || Promise.resolve()).then(() => S.tjAsr(pcmTj, words)).then(r => { console.log('[tj]', r.per, JSON.stringify(r.dbg), JSON.stringify(r.notes)); Object.entries(r.notes || {}).forEach(([id, n0]) => { const n = tjFilter(n0); if (!n.length) return; const [ai, wi] = id.split(':').map(Number); const m = L.marks[ai][wi]; if (m) { m.tj = n; n.forEach(x => feedAdd('tj', `🎧 «${S.ayahs[ai].w[wi].t}»: ${x.text}`)); } }); if (r.skipped) L.tjSkipped = (L.tjSkipped || 0) + 1; }).catch(e => console.error(e)).finally(() => { L.tjPend--; paintLive(); });
      }
      L.pos += consumed;
    } catch (e) { console.error(e); } finally { L.pending--; paintLive(); paintStatus(); }
  });
}
function paintStatus() { const c = $('#cap'); if (!c || !S.rec) return; const L = S.live; c.textContent = `بسمّع… ${A2(Math.floor((Date.now() - S.t0) / 1000))} ث${L.pending ? ' (بصحّح…)' : ''}، اضغط للإنهاء`; }

// ---------- skip / jump: act like a teacher (vibrate, say what was skipped, pause, ask) ----------
function skipMsg(from, to) {
  const L = S.live, m = new Map(); for (let k = from; k < to; k++) { const f = L.flat[k]; m.set(f.ai, (m.get(f.ai) || 0) + 1); }
  const full = [], part = []; for (const [ai, c] of m) (c >= Math.ceil(0.75 * S.ayahs[ai].w.length) ? full : part).push([ai, c]);
  const out = []; if (full.length) out.push((full.length > 1 ? 'سبت آيات ' : 'سبت آية ') + full.map(([ai]) => A2(S.ayahs[ai].n)).join(' و '));
  if (part.length) out.push('سبت ' + part.map(([ai, c]) => `${A2(c)} كلمة في آية ${A2(S.ayahs[ai].n)}`).join(' و ') + ` (من «${L.flat[from].t}»)`);
  return out.join('، ');
}
function backMsg(to) { const f = S.live.flat[to]; return `رجعت لورا لـ «${f.t}» (آية ${A2(S.ayahs[f.ai].n)})`; }
// first run of missing words that is a real skip: 2+ words in a row, OR one word that is a whole ayah by itself
function skipRun(miss, base) {
  const L = S.live; let run = null;
  for (let k = 0; k < miss.length; k++) {
    if (miss[k]) { if (!run) run = [k, k]; else run[1] = k; }
    else if (run) { if (run[1] > run[0] || oneWordAyah(base + run[0])) return run; run = null; }
  }
  if (run && (run[1] > run[0] || oneWordAyah(base + run[0]))) return run;
  return null;
}
function oneWordAyah(i) { const f = S.live.flat[i]; return !!f && S.ayahs[f.ai].w.length === 1; }
function askJump(kind, msg, keepBuf) {
  return new Promise((res) => {
    const L = S.live; L.paused = true; if (S.rec) { S.rec.paused = true; try { S.rec.mr && S.rec.mr.state === 'recording' && S.rec.mr.pause(); } catch {} }
    try { navigator.vibrate && navigator.vibrate([250, 120, 250]); } catch {}
    feedAdd('bad', '⚠️ ' + msg);
    const d = document.createElement('div'); d.id = 'jmp'; d.className = 'jmp';
    d.innerHTML = `<div class="jbox"><div class="jt">⚠️ ${msg}</div><button class="btn" id="jb">${kind === 'skip' ? 'ارجع اقرأ اللي فات' : 'ارجع لمكاني'}</button><button class="btn ghost" id="jc">كمّل من هنا</button></div>`;
    document.body.appendChild(d);
    const done = (c) => { d.remove(); if (c === 'back' || !keepBuf) { try { S.resetBuf && S.resetBuf(); } catch {} } L.paused = false; if (S.rec) { S.rec.paused = false; try { S.rec.mr && S.rec.mr.state === 'paused' && S.rec.mr.resume(); } catch {} } res(c); };
    document.getElementById('jb').onclick = () => done('back'); document.getElementById('jc').onclick = () => done('cont');
  });
}

async function startRec() {
  const WMODE = ls.get('wm', false);
  if (WMODE && !S.tjStream) { const c = $('#cap'); if (c) c.textContent = 'استنى نموذج الكلمة الفورية يخلص تحميل الأول…'; ensureTajweed().catch(() => {}); return; }
  if (!WMODE && S.model.state !== 'ready') { const c = $('#cap'); if (c) c.textContent = 'استنى النموذج يخلص تحميل الأول…'; ensureModel().catch(() => {}); return; }
  resetLive(); S.revealed = !S.hide;
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } }); }
  catch (e) { $('#cap').textContent = 'لازم تسمح للمتصفح باستخدام المايك'; return; }
  const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC({ sampleRate: 16000 });
  const src = ac.createMediaStreamSource(stream); const an = ac.createAnalyser(); an.fftSize = 512; src.connect(an);
  const sp = ac.createScriptProcessor(4096, 1, 1); const mute = ac.createGain(); mute.gain.value = 0; src.connect(sp); sp.connect(mute); mute.connect(ac.destination);
  const rate = ac.sampleRate; let seg = [], segLen = 0, speechLen = 0, silLen = 0, noise = 0.005, started = false;
  S.resetBuf = () => { seg = []; segLen = 0; speechLen = 0; silLen = 0; started = false; };
  const flush = () => { if (speechLen >= rate * 0.7) { const pcm = new Float32Array(segLen); let o = 0; for (const b of seg) { pcm.set(b, o); o += b.length; } pushSegment(pcm); } seg = []; segLen = 0; speechLen = 0; silLen = 0; };
  let wflush = null;
  if (WMODE) {
    const WB = { buf: [], len: 0, speech: 0, sil: 0, started: false, tick: 0 };
    const concat = () => { const o = new Float32Array(WB.len); let k = 0; for (const b of WB.buf) { o.set(b, k); k += b.length; } return o; };
    const job = (final) => { const L = S.live; L.pending++; paintStatus(); L.queue = L.queue.then(async () => {
      try {
        if (L.paused || !WB.len || WB.speech < rate * 0.3) return;
        const all = concat(); const MAXW = rate * (L.big ? 8 : 5); L.big = false; const ff = L.forceFinal; L.forceFinal = false; L.big = false; const win = all.length > MAXW ? all.slice(all.length - MAXW) : all.slice();
        const ctx = L.pos > 0 && !L.noctx ? 1 : 0; const words = L.flat.slice(L.pos - ctx, L.pos + 26).map(f => ({ id: f.ai + ':' + f.wi, k: S.curSurah + ':' + S.ayahs[f.ai].n, w: f.wi, n: S.ayahs[f.ai].w.length }));
        if (!words.length) return;
        const t0 = performance.now(); const wl = win.length; const win2 = win.slice(); const r = await S.tjStream(win, words, final || ff || WB.sil >= rate * 0.4, ctx);
        console.log('[wm]', Math.round(performance.now() - t0) + 'ms', 'win', (wl / rate).toFixed(1) + 's', 'commit', r.committed, JSON.stringify(r.dbg));
        r.res.forEach((x) => { const [ai, wi] = x.id.split(':').map(Number); const st = x.err <= 0.34 ? 'ok' : x.err >= 0.8 ? 'missing' : 'wrong'; const m = { st }; L.marks[ai][wi] = m; const tx = S.ayahs[ai].w[wi].t;
          if (st === 'wrong') feedAdd('bad', `✖ غلط في «${tx}»`); else if (st === 'missing') feedAdd('warn', `⚠️ فاتتك «${tx}»`);
          const n = tjFilter((r.notes || {})[x.id] || []); if (n.length) { m.tj = n; n.forEach(q => feedAdd('tj', `🎧 «${tx}»: ${q.text}`)); } });
        if (!final && !ff) {
          const run = skipRun(r.res.map(x => x.err >= 0.8), L.pos);
          if (run) {
            const from = L.pos + run[0], to = L.pos + run[1] + 1;
            const ch = await askJump('skip', skipMsg(from, to), true);
            if (ch === 'back') { for (let k = from; k < L.pos + r.committed; k++) { const f = L.flat[k]; L.marks[f.ai][f.wi] = null; } L.pos = from; L.noctx = true; L.stuck = 0; paintLive(); return; }
          }
        }
        if (r.committed) { L.stuck = 0; L.noctx = false; } else if ((r.nh || 0) >= 10 || wl >= rate * 2.5) L.stuck = (L.stuck || 0) + 1;
        const tail = r.res.slice(-3); const bad3 = tail.length >= 2 && tail.filter(x => x.err > 0.5).length >= 2;
        if (!final && (L.stuck >= 2 || bad3)) {
          const allw = L.flat.map(f => ({ id: f.ai + ':' + f.wi, k: S.curSurah + ':' + S.ayahs[f.ai].n, w: f.wi, n: S.ayahs[f.ai].w.length }));
          const cb = concat(); const rs = await S.tjResync(cb.length > rate * 8 ? cb.slice(cb.length - rate * 8) : cb, allw, L.pos + r.committed); console.log('[wm] resync', JSON.stringify(rs));
          if (rs.best >= 0 && rs.score >= Math.max(14, 0.8 * Math.min(rs.n, 30)) && rs.score - rs.localScore >= 4 && (rs.best < L.pos + r.committed - 2 || rs.best > L.pos + r.committed + 3)) {
            L.pos += r.committed; const to = rs.best; const kd = to > L.pos ? 'skip' : 'back';
            const ch = await askJump(kd, kd === 'skip' ? skipMsg(L.pos, to) : backMsg(to), true);
            if (ch === 'back') { L.noctx = true; L.stuck = 0; paintLive(); return; }
            if (to > L.pos) { for (let k = L.pos; k < to; k++) { const f = L.flat[k]; if (!L.marks[f.ai][f.wi]) L.marks[f.ai][f.wi] = { st: 'missing' }; } }
            L.pos = to; L.noctx = true; L.stuck = 0; L.big = true; L.forceFinal = true; paintLive(); WB.tick = rate; return;
          }
          if (bad3 && rs.best >= 0 && rs.score >= Math.max(14, 0.8 * Math.min(rs.n, 30))) {
            const p0 = L.pos; const fb = p0 + r.res.length - tail.length + tail.findIndex(x => x.err > 0.5);
            if (rs.best > fb) {
              const ch = await askJump('skip', skipMsg(fb, rs.best), true);
              if (ch === 'back') { for (let k = fb; k < p0 + r.committed; k++) { const f = L.flat[k]; L.marks[f.ai][f.wi] = null; } L.pos = fb; L.noctx = true; L.stuck = 0; paintLive(); return; }
              for (let k = fb; k < rs.best; k++) { const f = L.flat[k]; const mk = L.marks[f.ai][f.wi]; if (!mk || mk.st === 'wrong') L.marks[f.ai][f.wi] = { st: 'missing' }; }
              L.pos = rs.best; L.noctx = true; L.stuck = 0; L.big = true; L.forceFinal = true; paintLive(); WB.tick = rate; return;
            }
          }
          L.stuck = 1;
        }
        L.pos += r.committed; console.log('[wm] cut', r.cutFrame, 'all', (all.length / rate).toFixed(2), 'len', (WB.len / rate).toFixed(2));
        if (r.committed && r.cutFrame) { const off = all.length - wl + r.cutFrame * 320; const rest = concat().slice(Math.min(off, WB.len)); WB.buf = [rest]; WB.len = rest.length; WB.speech = Math.max(0, WB.speech - off); }
        else if (WB.len > rate * 12) { const rest = concat().slice(WB.len - rate * 8); WB.buf = [rest]; WB.len = rest.length; }
      } catch (e) { console.error(e); } finally { L.pending--; paintLive(); paintStatus(); }
    }); };
    wflush = () => { S.live.big = true; job(true); };
    S.resetBuf = () => { WB.buf = []; WB.len = 0; WB.speech = 0; WB.sil = 0; WB.started = false; WB.tick = 0; };
    sp.onaudioprocess = (e) => {
      if (S.rec && S.rec.paused) return;
      const x = new Float32Array(e.inputBuffer.getChannelData(0)); let r = 0; for (let i = 0; i < x.length; i++) r += x[i] * x[i]; r = Math.sqrt(r / x.length);
      const thr = Math.max(0.012, noise * 3);
      if (r > thr) { WB.started = true; WB.speech += x.length; WB.sil = 0; } else { noise = noise * 0.95 + r * 0.05; if (WB.started) WB.sil += x.length; }
      if (WB.started && !(r <= thr && WB.sil > rate * 0.6)) { WB.buf.push(x); WB.len += x.length; }
      WB.tick += x.length; if (WB.tick >= rate * 0.4 && S.live.pending < 1) { WB.tick = 0; job(false); }
    };
  } else
  sp.onaudioprocess = (e) => {
    if (S.rec && S.rec.paused) return;
    const x = new Float32Array(e.inputBuffer.getChannelData(0)); let r = 0; for (let i = 0; i < x.length; i++) r += x[i] * x[i]; r = Math.sqrt(r / x.length);
    const thr = Math.max(0.012, noise * 3);
    if (r > thr) { started = true; speechLen += x.length; silLen = 0; seg.push(x); segLen += x.length; }
    else { noise = noise * 0.95 + r * 0.05; if (started) { silLen += x.length; seg.push(x); segLen += x.length; } }
    if (started && ((silLen >= rate * 0.4 && speechLen > 0) || segLen >= rate * 14)) { flush(); if (!(segLen)) started = false; }
  };
  let mr = null; try { mr = new MediaRecorder(stream); S.chunks = []; mr.ondataavailable = e => e.data.size && S.chunks.push(e.data); mr.start(); } catch {}
  stopAudio(); S.rec = { stream, ac, sp, flush: wflush || flush, mr, state: 'recording' }; S.t0 = Date.now(); drawRecord('rec');
  const buf = new Uint8Array(an.frequencyBinCount); const cv = $('#wave'); const g = cv.getContext('2d');
  const draw = () => { if (!S.rec) return; an.getByteFrequencyData(buf); g.clearRect(0, 0, 480, 56); const n = 48; for (let i = 0; i < n; i++) { const v = buf[Math.floor(i * 60 / n) + 2] / 255; const h = 4 + v * 50; g.fillStyle = '#d4af37'; g.fillRect(480 - (i + 1) * 10, 28 - h / 2, 6, h); } paintStatus(); S.raf = requestAnimationFrame(draw); };
  draw(); paintLive();
}
async function stopRec() {
  const R = S.rec; if (!R) return; R.flush(); try { R.sp.disconnect(); } catch {}
  R.stream.getTracks().forEach(t => t.stop()); try { R.ac.close(); } catch {} cancelAnimationFrame(S.raf); S.rec = null;
  $('#cap').textContent = 'بنخلّص التصحيح…'; $('#mic').disabled = true;
  if (R.mr && R.mr.state !== 'inactive') await new Promise(res => { R.mr.onstop = res; try { R.mr.stop(); } catch { res(); } });
  S.audioBlob = S.chunks && S.chunks.length ? new Blob(S.chunks, { type: (R.mr && R.mr.mimeType) || 'audio/webm' }) : null;
  await S.live.queue; await (S.live.tjQueue || Promise.resolve()); showResult();
}
function stopStream() { try { S.rec?.mr?.state === 'recording' && S.rec.mr.stop(); } catch {} try { S.rec?.stream.getTracks().forEach(t => t.stop()); S.rec?.ac.close(); } catch {} cancelAnimationFrame(S.raf); S.rec = null; }

function wordNote(m, w) {
  if (tjOn() && S.tjAsr) return m.tj && m.tj.length ? m.tj.map(n => `<div class="note">🎧 ${n.text}</div>`).join('') : '';
  return w.r.length ? `<div class="note">🔎 تنبيه تجويد في الكلمة: ${[...new Set(w.r)].map(c => TJ[c] ? TJ[c][0] : '').filter(Boolean).join('، ')}</div>` : '';
}
// ---------- result ----------
function showResult() {
  const heard = S.live.heard.join(' ');
  const flat = S.live.flat; const marks = S.live.marks.map(r => r.map(m => m || { st: 'missing' }));
  const words = flat.map(f => marks[f.ai][f.wi]);
  const sc = score(words); const wrong = words.filter(w => w.st === 'wrong').length, miss = words.filter(w => w.st === 'missing').length;
  const bad = S.ayahs.map((a, ai) => ({ a, ai, errs: a.w.map((w, wi) => ({ w, wi, m: marks[ai][wi] })).filter(x => x.m.st === 'wrong' || x.m.st === 'missing') })).filter(x => x.errs.length);
  const name = S.surahs.find(s => s.n == S.curSurah).name.replace(/^سورة /, '');
  const rules = {}, weak = []; bad.forEach(x => x.errs.forEach(e => { weak.push(e.w.t); e.w.r.forEach(c => { if (TJ[c] && !['silent'].includes(TJ[c][1])) rules[c] = (rules[c] || 0) + 1; }); }));
  const h = ls.get('hist', []); h.unshift({ day: new Date().toDateString(), d: today(), name, s: S.curSurah, a: S.ayahs[0].n, b: S.ayahs.at(-1).n, score: sc, words: words.length, rules, weak: weak.slice(0, 12) }); ls.set('hist', h.slice(0, 400));
  const tjUsed = tjOn() && S.tjAsr; const tjWords = []; S.ayahs.forEach((a, ai) => a.w.forEach((w, wi) => { const m = marks[ai][wi]; if (m && m.tj && m.tj.length) tjWords.push({ a, w, m }); }));
  const tjCard = !tjUsed ? '' : `<div class="card"><h3 style="color:var(--gold2);margin-bottom:6px">🎧 ملاحظات التجويد من صوتك</h3>${tjWords.length ? tjWords.map(x => `<div class="item"><span style="font-family:'Amiri Quran';font-size:22px">${x.w.t}</span> <span class="cap">(آية ${A2(x.a.n)})</span>${x.m.tj.map(n => `<div class="note">${n.text}</div>`).join('')}</div>`).join('') : '<div class="cap">ما اتكشفتش ملاحظات تجويد واضحة في التسميع ده.</div>'}<div class="disc" style="text-align:right">الكشف تقريبي ومبني على تحليل صوتك بنموذج ذكاء اصطناعي، وممكن يغلط. راجع مع شيخ.</div></div>`;
  h[0].tjn = tjWords.flatMap(x => x.m.tj.map(n => n.kind === 'letter' || n.kind === 'harakah' ? 'نطق الحروف والحركات' : n.text.split(':')[0])); ls.set('hist', h);
  const taskMsg = completeTask(sc); const kids = S.kids(); const stars = sc >= 90 ? 3 : sc >= 70 ? 2 : 1;
  const C = 2 * Math.PI * 70; S.revealed = true;
  app.innerHTML = `<div class="top"><button class="back" id="back">→ الرئيسية</button><div class="brand" style="font-size:18px">النتيجة</div><span></span></div>
  ${kids ? `<div class="card" style="text-align:center"><div style="font-size:44px">${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)}</div><b>${stars == 3 ? 'ما شاء الله! ممتاز يا بطل' : stars == 2 ? 'برافو! قربت جدًا' : 'حلو! جرّب تاني وهتبقى أحسن'}</b></div>` : ''}${taskMsg ? `<div class="card" style="border-color:var(--gold)">${taskMsg}</div>` : ''}${chalCmp()}
  <div class="card"><div class="ring"><svg width="170" height="170" viewBox="0 0 170 170"><circle cx="85" cy="85" r="70" fill="none" stroke="#1f3a2b" stroke-width="12"/><circle cx="85" cy="85" r="70" fill="none" stroke="#d4af37" stroke-width="12" stroke-linecap="round" stroke-dasharray="${C * sc / 100} ${C}"/></svg><b>${A2(sc)}٪</b></div>
  <div class="stats"><div><b style="color:var(--bad)">${A2(wrong)}</b><span>كلمات غلط</span></div><div><b style="color:var(--warn)">${A2(miss)}</b><span>كلمات ناقصة</span></div><div><b>${A2(words.length)}</b><span>إجمالي الكلمات</span></div></div></div>
  <div class="card"><div class="ayahs" style="font-size:26px">${ayahHTML(marks)}</div><div class="legend"><span style="color:var(--ok)">● صح</span><span style="color:var(--bad)">● غلط</span><span style="color:var(--warn)">● ناقصة</span></div></div>
  ${tjCard}
  ${bad.length ? `<div class="card"><h3 style="color:var(--gold2);margin-bottom:6px">قايمة المراجعة</h3>${bad.map(x => `<div class="item"><b>آية ${A2(x.a.n)}</b>${x.errs.map(e => `<div style="margin-top:6px"><span style="font-family:'Amiri Quran';font-size:22px">${e.w.t}</span><span class="tag ${e.m.st == 'wrong' ? 'bad' : 'miss'}">${e.m.st == 'wrong' ? 'اتقرت: ' + e.m.heard : 'ناقصة'}</span>${wordNote(e.m, e.w)}</div>`).join('')}</div>`).join('')}
    <button class="btn" id="retryBad">أعد الآيات اللي غلطت فيها بس</button></div>` : '<div class="card" style="text-align:center">ما شاء الله، مفيش أخطاء ظاهرة 🎉</div>'}
  <button class="btn ghost" id="again">أعد نفس الآيات</button>
  <div class="row" style="margin-top:10px"><button class="btn ghost" id="shSheikh" style="margin:0">📤 ابعت للشيخ</button><button class="btn ghost" id="shChal" style="margin:0">🏆 تحدّى صاحبك</button></div>
  <details class="card" style="margin-top:14px"><summary style="cursor:pointer;color:var(--mut)">اللي سمعه النموذج</summary><p style="font-family:'Amiri Quran';font-size:20px;line-height:2">${heard}</p></details>
  <div class="disc">⚠️ التصحيح تقريبي وممكن يغلط في الكلمة أو يفوّت (نموذج Tarteel Whisper، خطأ كلمات حوالي ١٤٪ في اختبارهم). راجع مع شيخ. ${QML_AR}</div>`;
  $('#back').onclick = home; $('#again').onclick = () => { S.revealed = !S.hide; resetLive(); drawRecord('idle'); };
  $('#shSheikh').onclick = () => shareResult(name, sc, wrong, miss, bad); $('#shChal').onclick = () => shareChallenge(name, sc);
  const rb = $('#retryBad'); if (rb) rb.onclick = () => { S.ayahs = bad.map(x => x.a); S.revealed = !S.hide; resetLive(); drawRecord('idle'); };
}

// ---------- navigation ----------
function navHTML(active) { const t = [['home', '🏠', 'الرئيسية'], ['plan', '📅', 'الخطة'], ['report', '📊', 'التقرير'], ['settings', '⚙️', 'إعدادات']]; return `<nav class="nav">${t.map(x => `<button data-go="${x[0]}" class="${x[0] == active ? 'on' : ''}"><span>${x[1]}</span>${x[2]}</button>`).join('')}</nav><div style="height:70px"></div>`; }
function navWire() { document.querySelectorAll('.nav button').forEach(b => b.onclick = () => go(b.dataset.go)); }
function go(t) { stopAudio(); ({ home, plan: planScreen, report: reportScreen, settings: settingsScreen })[t](); window.scrollTo(0, 0); }

// ---------- listen to the sheikh ----------
function stopAudio() { if (S.audio) { S.audio.pause(); S.audio = null; } const b = $('#listen'); if (b) b.textContent = '🔊 استمع للشيخ'; }
function playAyahs() {
  const rec = ls.get('reciter', 'Alafasy_128kbps'); const list = S.ayahs.map(a => `https://everyayah.com/data/${rec}/${pad3(S.curSurah)}${pad3(a.n)}.mp3`); let i = 0;
  const next = () => { if (i >= list.length) { stopAudio(); return; } const au = new Audio(list[i++]); S.audio = au; au.onended = next; au.onerror = () => { stopAudio(); const c = $('#cap'); if (c) c.textContent = 'تعذر تشغيل التلاوة، تأكد من الإنترنت'; }; au.play().catch(() => stopAudio()); };
  const b = $('#listen'); if (b) b.textContent = '⏹ إيقاف التلاوة'; next();
}

// ---------- sharing ----------
async function shareOut(text, file, url) {
  try {
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text }); return; }
    if (navigator.share) { await navigator.share({ text, url }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  window.open('https://wa.me/?text=' + encodeURIComponent(url ? text + '\n' + url : text), '_blank');
}
function shareResult(name, sc, wrong, miss, bad) {
  const lines = [`تسميع سورة ${name} آية ${A2(S.ayahs[0].n)}–${A2(S.ayahs.at(-1).n)}`, `النتيجة: ${A2(sc)}٪ (غلط ${A2(wrong)}، ناقص ${A2(miss)})`];
  if (bad.length) lines.push('الأخطاء: ' + bad.map(x => `آية ${A2(x.a.n)}: ` + x.errs.map(e => e.w.t).join('، ')).join(' | '));
  lines.push('(تقييم تقريبي من تطبيق مُسمِّع، محتاج مراجعتك يا شيخ)');
  let file = null; if (S.audioBlob) { const ty = S.audioBlob.type || 'audio/webm'; const ext = /mp4/.test(ty) ? 'm4a' : /ogg/.test(ty) ? 'ogg' : 'webm'; file = new File([S.audioBlob], `tasmee-${name}.${ext}`, { type: ty.split(';')[0] }); }
  shareOut(lines.join('\n'), file);
}
function shareChallenge(name, sc) {
  const d = { s: S.curSurah, n: name, a: S.ayahs[0].n, b: S.ayahs.at(-1).n, sc };
  const url = location.origin + location.pathname + '#c=' + btoa(unescape(encodeURIComponent(JSON.stringify(d))));
  shareOut(`🏆 تحدّيتك في مُسمِّع: سورة ${name} آية ${A2(d.a)}–${A2(d.b)}. جبت ${A2(sc)}٪، تقدر تعدّيني؟`, null, url);
}
function chalCmp() { if (!S.task || S.task.type !== 'challenge') return ''; const me = S.lastScore, him = S.task.sc; ls.set('chal', null); return `<div class="card" style="text-align:center;border-color:var(--gold)"><b>🏆 ${me > him ? 'كسبت التحدي!' : me == him ? 'تعادل!' : 'صاحبك كسب المرة دي'}</b><div class="cap">إنت ${A2(me)}٪ ضد ${A2(him)}٪</div></div>`; }

// ---------- hifz plan with spaced review ----------
function planTasks(pl) {
  const t = [], c = S.surahs ? S.surahs.find(x => x.n == pl.surah).c : 999;
  if (pl.doneDay !== today() && pl.ptr <= c) t.push({ type: 'new', s: pl.surah, a: pl.ptr, b: Math.min(pl.ptr + pl.per - 1, c) });
  pl.reviews.filter(r => r.due <= today()).sort((x, y) => x.due - y.due).forEach(r => t.push({ type: 'review', s: r.s, a: r.a, b: r.b, id: r.id }));
  return t;
}
function completeTask(sc) {
  S.lastScore = sc; const tk = S.task; const pl = ls.get('plan', null);
  if (!tk || !pl || (tk.type !== 'new' && tk.type !== 'review')) return '';
  let msg = '';
  if (tk.type === 'new') {
    if (sc >= 80) { pl.ptr = tk.b + 1; pl.doneDay = today(); pl.reviews.push({ id: 'r' + Date.now(), s: tk.s, a: tk.a, b: tk.b, due: today() + INT[0], step: 0 }); msg = '📅 تمام، الحفظ الجديد اتسجّل وهتراجعه بكرة.'; }
    else msg = '📅 الدرجة أقل من ٨٠٪، كرّر نفس الحفظ الجديد قبل ما تكمل.';
  } else {
    const r = pl.reviews.find(x => x.id === tk.id); if (r) {
      if (sc >= 80) { r.step++; if (r.step >= INT.length) { pl.reviews = pl.reviews.filter(x => x !== r); msg = '📅 المراجعة دي خلصت كل مراحلها 🎉'; } else { r.due = today() + INT[r.step]; msg = `📅 المراجعة الجاية بعد ${A2(INT[r.step])} ${INT[r.step] == 1 ? 'يوم' : 'أيام'}.`; } }
      else { r.step = 0; r.due = today() + 1; msg = '📅 هنعيد المراجعة دي بكرة.'; }
    }
  }
  ls.set('plan', pl); return msg;
}
async function planScreen() {
  await loadSurahs(); const pl = ls.get('plan', null);
  if (!pl) {
    app.innerHTML = `<div class="top"><div class="brand">خطة الحفظ</div><span></span></div><div class="card"><div class="cap" style="text-align:right;margin-bottom:10px">اختار السورة اللي بتحفظها وكام آية في اليوم. التطبيق هيطلبلك الحفظ الجديد كل يوم، ويجدول مراجعة الآيات القديمة بعد ١ ثم ٣ ثم ٧ ثم ١٤ ثم ٣٠ يوم.</div>
    <label class="lbl">السورة</label><select id="psur">${S.surahs.map(x => `<option value="${x.n}" ${x.n == 112 ? 'selected' : ''}>${A2(x.n)}. ${x.name.replace(/^سورة /, '')} (${A2(x.c)})</option>`).join('')}</select>
    <div class="row" style="margin-top:12px"><div><label class="lbl">أبدأ من آية</label><input type="number" id="pa" min="1" value="1"></div><div><label class="lbl">آيات في اليوم</label><input type="number" id="pp" min="1" max="20" value="3"></div></div>
    <button class="btn" id="pmk">ابدأ الخطة</button></div>${navHTML('plan')}`;
    $('#pmk').onclick = () => { ls.set('plan', { surah: +$('#psur').value, ptr: Math.max(1, +$('#pa').value || 1), per: Math.max(1, +$('#pp').value || 3), doneDay: -1, reviews: [] }); planScreen(); };
    navWire(); return;
  }
  const c = S.surahs.find(x => x.n == pl.surah).c, tasks = planTasks(pl), upcoming = pl.reviews.filter(r => r.due > today()).sort((a, b) => a.due - b.due);
  app.innerHTML = `<div class="top"><div class="brand">خطة الحفظ</div><span class="streak">${sname(pl.surah)}</span></div>
  <div class="card"><div class="cap" style="text-align:right">التقدم: ${A2(Math.min(pl.ptr - 1, c))} من ${A2(c)} آية</div><div class="prog"><i style="width:${Math.round(100 * Math.min(pl.ptr - 1, c) / c)}%"></i></div></div>
  <div class="card"><h3 style="color:var(--gold2);margin-bottom:6px">مهام النهاردة</h3>${tasks.length ? tasks.map((t, i) => `<div class="item"><b>${t.type == 'new' ? '🆕 حفظ جديد' : '🔁 مراجعة'}</b> ${sname(t.s)} آية ${A2(t.a)}–${A2(t.b)}<button class="btn pt" data-i="${i}" style="margin-top:8px">ابدأ التسميع</button></div>`).join('') : '<div class="cap">خلصت كل مهام النهاردة ما شاء الله ✅</div>'}${pl.ptr > c ? '<div class="note">خلصت حفظ السورة كلها! ممكن تبدأ خطة جديدة من تحت.</div>' : ''}</div>
  ${upcoming.length ? `<div class="card"><h3 style="font-size:15px;color:var(--gold2);margin-bottom:6px">مراجعات جاية</h3>${upcoming.slice(0, 6).map(r => `<div class="hist"><span>${sname(r.s)} ${A2(r.a)}–${A2(r.b)}</span><span>بعد ${A2(r.due - today())} يوم</span></div>`).join('')}</div>` : ''}
  <button class="btn ghost" id="prst">خطة جديدة</button>${navHTML('plan')}`;
  document.querySelectorAll('.pt').forEach(b => b.onclick = () => { const t = tasks[+b.dataset.i]; S.surah = t.s; S.from = t.a; S.to = t.b; save(); startSession({ surah: t.s, from: t.a, to: t.b, task: { type: t.type, id: t.id, s: t.s, a: t.a, b: t.b } }); });
  $('#prst').onclick = () => { if (confirm('تبدأ خطة جديدة وتمسح الحالية؟')) { ls.set('plan', null); planScreen(); } }; navWire();
}

// ---------- weekly report ----------
async function reportScreen() {
  await loadSurahs(); const hist = ls.get('hist', []); const t0 = today(); const wk = hist.filter(h => (h.d ?? 0) > t0 - 7);
  const days = []; for (let i = 6; i >= 0; i--) { const d = t0 - i; const hs = wk.filter(h => h.d === d); days.push({ d, n: hs.length, avg: hs.length ? Math.round(hs.reduce((a, b) => a + b.score, 0) / hs.length) : 0 }); }
  const names = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const rules = {}, weak = {}; wk.forEach(h => { Object.entries(h.rules || {}).forEach(([c, n]) => rules[c] = (rules[c] || 0) + n); (h.weak || []).forEach(w => weak[w] = (weak[w] || 0) + 1); });
  const tjc = {}; wk.forEach(h => (h.tjn || []).forEach(t => tjc[t] = (tjc[t] || 0) + 1)); const topT = Object.entries(tjc).sort((a, b) => b[1] - a[1]).slice(0, 3); const topR = Object.entries(rules).sort((a, b) => b[1] - a[1]).slice(0, 3), topW = Object.entries(weak).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const avg = wk.length ? Math.round(wk.reduce((a, b) => a + b.score, 0) / wk.length) : 0, wordsN = wk.reduce((a, b) => a + (b.words || 0), 0);
  const adv = !wk.length ? 'سمّع كام مرة الأسبوع ده وهيظهرلك تقرير كامل.' : topT.length ? `ركّز الأسبوع الجاي على: ${topT.map(x => x[0]).join('، ')}. دي أكتر ملاحظات التجويد اللي اتكشفت من صوتك.` : topR.length ? `ركّز الأسبوع الجاي على: ${topR.map(x => TJ[x[0]][0]).join('، ')}. دي أكتر الأحكام اللي كانت في كلمات غلطت فيها.` : avg >= 90 ? 'مستواك ممتاز، كمّل ووسّع المراجعة.' : 'راجع الآيات اللي غلطت فيها وأعد التسميع.';
  app.innerHTML = `<div class="top"><div class="brand">تقرير الأسبوع</div><span></span></div>
  <div class="card"><div class="stats" style="margin:0"><div><b>${A2(wk.length)}</b><span>محاولات</span></div><div><b>${A2(avg)}٪</b><span>متوسط الدرجة</span></div><div><b>${A2(wordsN)}</b><span>كلمة اتسمّعت</span></div></div>
  <div style="display:flex;gap:6px;align-items:flex-end;height:120px;margin-top:16px;direction:rtl">${days.map(x => `<div style="flex:1;text-align:center"><div style="height:${Math.max(4, x.avg)}px;background:${x.n ? 'linear-gradient(180deg,var(--gold2),var(--gold))' : '#1f3a2b'};border-radius:6px 6px 0 0"></div><div style="font-size:10px;color:var(--mut);margin-top:4px">${names[new Date((x.d + 0.5) * 864e5).getUTCDay()]}</div></div>`).join('')}</div></div>
  ${topW.length ? `<div class="card"><h3 style="font-size:15px;color:var(--gold2);margin-bottom:6px">أكتر كلمات غلطت فيها</h3>${topW.map(x => `<span style="font-family:'Amiri Quran';font-size:22px;margin-inline-end:14px">${x[0]}</span>`).join('')}</div>` : ''}
  <div class="card"><h3 style="font-size:15px;color:var(--gold2);margin-bottom:6px">نصيحة</h3><div>${adv}</div><div class="disc" style="text-align:right">نصيحة التجويد بتتحسب من تحليل صوتك لو كشف التجويد شغال، وإلا من نص المصحف للكلمات الغلط.</div></div>${navHTML('report')}`; navWire();
}

// ---------- settings ----------
async function settingsScreen() {
  const rt = ls.get('remind', ''), rec = ls.get('reciter', 'Alafasy_128kbps');
  app.innerHTML = `<div class="top"><div class="brand">إعدادات</div><span></span></div>
  <div class="card"><div class="toggle"><span>وضع الأطفال (واجهة أكبر ونجوم)</span><div class="sw ${S.kids() ? 'on' : ''}" id="kd"></div></div></div>
  <div class="card"><b>مستوى التصحيح</b>${lvlBar("lvs")}</div>
  <div class="card"><div class="toggle"><span>وضع الكلمة الفورية (تصحيح كل كلمة وانت بتقرأ، تجريبي)</span><div class="sw ${ls.get('wm', false) ? 'on' : ''}" id="wmt"></div></div></div>
  <div class="card"><div class="toggle"><span>كشف التجويد من صوتك (تحميل حوالي ١٢٠ ميجا مرة واحدة)</span><div class="sw ${tjOn() ? 'on' : ''}" id="tjt"></div></div></div>
  <div class="card"><label class="lbl">صوت القارئ للاستماع</label><select id="rc">${Object.entries(RECITERS).map(([k, v]) => `<option value="${k}" ${k == rec ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
  <div class="card"><label class="lbl">تذكير يومي بالتسميع</label><input type="time" id="rm" value="${rt}" style="width:100%;background:var(--bg2);color:var(--txt);border:1px solid var(--line);border-radius:12px;padding:12px;font:inherit;font-size:16px">
  <button class="btn" id="ics">أضف التذكير لتقويم الموبايل</button><button class="btn ghost" id="ntf">فعّل تنبيه المتصفح</button><div class="disc" style="text-align:right">تذكير التقويم هو الأضمن: بيرن حتى والتطبيق مقفول. تنبيه المتصفح بيشتغل بس والتطبيق مفتوح، ومعاه بانر تذكير في الرئيسية.</div></div>
  <div class="card"><button class="btn ghost" id="abt" style="margin:0 0 10px">عن التطبيق والتنبيه المهم</button><button class="btn ghost" id="clr" style="margin:0">مسح كل البيانات من الموبايل</button></div>${navHTML('settings')}`; navWire();
  $('#kd').onclick = () => { ls.set('kids', !S.kids()); document.body.classList.toggle('kids', S.kids()); $('#kd').classList.toggle('on', S.kids()); };
  lvlWire('lvs'); $('#wmt').onclick = () => { const on = !ls.get('wm', false); ls.set('wm', on); if (on) { ls.set('tj', true); $('#tjt').classList.add('on'); ensureTajweed().catch(() => {}); } $('#wmt').classList.toggle('on', on); };
  $('#tjt').onclick = () => { ls.set('tj', !tjOn()); $('#tjt').classList.toggle('on', tjOn()); if (tjOn() && S.model.state === 'ready') ensureTajweed().catch(() => {}); };
  $('#abt').onclick = () => aboutScreen(false);
  $('#rc').onchange = (e) => ls.set('reciter', e.target.value);
  $('#rm').onchange = (e) => ls.set('remind', e.target.value);
  $('#ics').onclick = () => { const t = $('#rm').value || '20:00'; ls.set('remind', t); const [h, m] = t.split(':'); const n = new Date(); const ds = `${n.getFullYear()}${String(n.getMonth() + 1).padStart(2, '0')}${String(n.getDate()).padStart(2, '0')}T${h}${m}00`;
    const ics = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Tasmee//AR\r\nBEGIN:VEVENT\r\nUID:tasmee-daily@local\r\nDTSTAMP:${ds}\r\nDTSTART:${ds}\r\nDURATION:PT15M\r\nRRULE:FREQ=DAILY\r\nSUMMARY:وقت التسميع - مُسمِّع\r\nBEGIN:VALARM\r\nTRIGGER:PT0M\r\nACTION:DISPLAY\r\nDESCRIPTION:وقت التسميع\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'tasmee-reminder.ics'; document.body.appendChild(a); a.click(); a.remove(); };
  $('#ntf').onclick = async () => { if (!('Notification' in window)) { alert('المتصفح مش بيدعم التنبيهات'); return; } const r = await Notification.requestPermission(); alert(r === 'granted' ? 'تم التفعيل' : 'لم يتم السماح'); };
  $('#clr').onclick = () => { if (confirm('تمسح كل المحاولات والخطة والإعدادات؟')) { localStorage.clear(); location.hash = ''; location.reload(); } };
}

// ---------- about / required AI notice ----------
function aboutScreen(first) {
  app.innerHTML = `<div class="top"><div class="brand">مُسمِّع</div><span></span></div>
  <div class="card" style="border-color:var(--gold)"><h3 style="color:var(--gold2);margin-bottom:10px">⚠️ تنبيه مهم</h3>
  <div style="font-size:19px;line-height:2;text-align:center">${QML_AR}</div>
  <div dir="ltr" style="font-size:14px;line-height:1.7;color:var(--mut);margin-top:14px;text-align:left">${QML_EN}</div></div>
  <div class="card"><div class="cap" style="text-align:right;line-height:1.9">التطبيق مجاني وبدون إعلانات، وكل تحليل الصوت بيحصل على موبايلك ومفيش صوت بيتبعت لأي سيرفر.<br>النماذج المستخدمة:<br>• Tarteel whisper-base-ar-quran (ترخيص Apache-2.0) لتتبع الكلمات.<br>• مُعلّم القرآن quran-muaalem من obadx (ترخيص QML 1.0) لكشف التجويد من الصوت، بنسخة مصغّرة ومضغوطة.<br>• نص المصحف من api.alquran.cloud، وتلاوات الشيوخ من everyayah.com.</div></div>
  ${first ? '<button class="btn" id="ack">فهمت، ابدأ</button>' : '<button class="btn ghost" id="bk">رجوع</button>'}`;
  if (first) $('#ack').onclick = () => { ls.set('qml_ack', true); home(); }; else $('#bk').onclick = () => home();
}
// ---------- boot ----------
function parseChallenge() { const m = location.hash.match(/^#c=(.+)$/); if (!m) return; try { const d = JSON.parse(decodeURIComponent(escape(atob(m[1])))); if (d && d.s && d.a && d.b && d.sc != null) ls.set('chal', { s: +d.s, n: String(d.n).slice(0, 40), a: +d.a, b: +d.b, sc: +d.sc }); } catch {} history.replaceState(null, '', location.pathname); }
parseChallenge();
setInterval(() => { try { const rt = ls.get('remind', null); if (rt && 'Notification' in window && Notification.permission === 'granted') { const n = new Date(), k = n.toDateString() + rt; if (rt === `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}` && ls.get('lastNtf', '') !== k) { ls.set('lastNtf', k); new Notification('مُسمِّع', { body: 'وقت التسميع اليومي' }); } } } catch {} }, 30000);
if (ls.get('qml_ack', false)) home(); else aboutScreen(true);
