import { norm, align, alignLive, score, TJ, tjAyah, tjcWord, stripBism } from './core.js';
const MODEL = 'nael239/tasme3-whisper-base-ar-quran-web';
// Web build: look only. Nothing may download or wait: no ASR model, no tajweed model, no CDN.
const NO_MODEL = true;
const $ = (s) => document.querySelector(s);
const app = $('#app');
const ls = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const A2 = (n) => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const today = () => { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 864e5); };
const pad3 = (n) => String(n).padStart(3, '0');
const INT = [1, 3, 7, 14, 30];
const RECITERS = [
  { k: 'Husary_128kbps', n: 'الشيخ محمود خليل الحصري', d: 'مرتل · مصر' },
  { k: 'Minshawy_Murattal_128kbps', n: 'الشيخ محمد صديق المنشاوي', d: 'مرتل · مصر' },
  { k: 'Abdul_Basit_Murattal_192kbps', n: 'الشيخ عبد الباسط عبد الصمد', d: 'مجوّد · مصر' },
  { k: 'Alafasy_128kbps', n: 'الشيخ مشاري راشد العفاسي', d: 'مرتل · الكويت' },
  { k: 'MaherAlMuaiqly128kbps', n: 'الشيخ ماهر المعيقلي', d: 'مرتل · السعودية' },
];
const IC = {
  back: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 019.5 4a7 7 0 1010.5 10.5z"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.6"/></svg>',
  eyeoff: '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-6 10-6c1.7 0 3.2.4 4.5 1M22 12s-3.6 6-10 6c-1.7 0-3.2-.4-4.5-1"/><path d="M4 4l16 16"/></svg>',
  full: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  minus: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  mic: '<svg viewBox="0 0 24 24"><path d="M12 14a3 3 0 003-3V6a3 3 0 10-6 0v5a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 006 6.9V21h2v-3.1A7 7 0 0019 11h-2z"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" rx="2"/></svg>',
  book: '<svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 016.5 3H19v15H6.5A2.5 2.5 0 004 20.5z"/><path d="M4 20.5V5.5"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24"><path d="M7 4h10v16l-5-3.5L7 20z"/></svg>',
  people: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.2"/><path d="M5.5 20c0-3.3 2.9-5.5 6.5-5.5s6.5 2.2 6.5 5.5"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="7" y="5" width="3.6" height="14" rx="1"/><rect x="13.4" y="5" width="3.6" height="14" rx="1"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M18 5v14L8 12z"/><rect x="5" y="5" width="2.2" height="14" rx="1"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M6 5v14l10-7z"/><rect x="16.8" y="5" width="2.2" height="14" rx="1"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"/></svg>',
  redo: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 5V1L7 6l5 5V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
};

const S = {
  meta: null, page: null, pageNum: ls.get('page', 3), font: ls.get('font', 35), night: ls.get('night', true),
  full: false, revealed: true, tab: 'mushaf', fihTab: 'surah', fihJuz: null,
  model: { state: 'idle', pct: 0 }, asr: null, ayahs: [], curSurah: 1, live: null, rec: null,
  msh: { i: 0 }, audio: null, player: null, mshRec: ls.get('reciter', 'Husary_128kbps'),
};
S.tj = { state: 'idle', pct: 0 };
const LVL = () => ls.get('lvl', 2);
const LVLN = { 1: 'متساهل', 2: 'عادي', 3: 'متشدد' };
const LVLD = { 1: 'الكلمات بس: غلط أو ناقصة أو قفز، من غير ملاحظات نطق', 2: 'الكلمات + حرف اتنطق غلط أو ناقص + مد ناقص أو متغيّر', 3: 'كل ملاحظات النطق اللي التطبيق يقدر يكتشفها (حروف، حركات، حروف المد وأماكن القلقلة) بحساسية أعلى، وفيه احتمال تنبيهات غلط. مش بيقيس طول المد ولا الغنة' };
const tjFilter = (n) => { const l = LVL(); if (l === 1) return []; if (l === 3) return n; return n.filter(x => x.kind === 'letter' || x.kind === 'madd'); };
const FS = [26, 28, 30, 32, 35];
const MUSHAF_K = 0.693;
// line-break mode: 'reflow' fills the card and justifies (the approved look), 'printed' keeps the
// mushaf's own line division from line_number. Flippable with ?breaks=printed or localStorage.
const BREAKS = (() => { try { const u = new URLSearchParams(location.search).get('breaks'); if (u === 'printed' || u === 'reflow') return u; } catch (e) {} return ls.get('breaks', 'reflow'); })();
const ZOOM = [0.80, 0.85, 0.90, 0.95, 1.00];
const PREV_FS = [19, 21, 23, 24, 25];
const fsIdx = () => Math.max(0, FS.indexOf(S.font) < 0 ? 2 : FS.indexOf(S.font));

// ---------- data ----------
async function getJSON(url) { for (let i = 0; i < 4; i++) { try { const r = await fetch(url); if (r.ok) { const j = await r.json(); if (j && j.data) return j.data; } } catch {} await new Promise(r => setTimeout(r, 600 * (i + 1))); } throw new Error('تعذر تحميل بيانات المصحف، اتأكد من الإنترنت'); }
async function loadMeta() {
  if (S.meta) return S.meta;
  S.meta = ls.get('meta1', null);
  if (S.meta) return S.meta;
  const m = await getJSON('https://api.alquran.cloud/v1/meta');
  S.meta = { surahs: m.surahs.references, pages: m.pages.references, juzs: m.juzs.references };
  ls.set('meta1', S.meta); return S.meta;
}
function sname(n) { const m = S.meta; if (!m) return ''; const s = m.surahs.find(x => x.number == n); return s ? s.name.replace(/^سُورَةُ\s*/, '').replace(/^سورة\s*/, '') : ''; }
function sInfo(n) { return S.meta.surahs.find(x => x.number == n) || {}; }
function surahStartPage(n) { let p = 1; S.meta.pages.forEach((r, i) => { if (r.surah < n || (r.surah === n && r.ayah <= 1)) p = i + 1; }); return p; }
function juzStartPage(j) { const r = S.meta.juzs[j - 1]; if (!r) return 1; let p = 1; S.meta.pages.forEach((x, i) => { if (x.surah < r.surah || (x.surah == r.surah && x.ayah <= r.ayah)) p = i + 1; }); return p; }
function surahsInJuz(j) {
  const a = S.meta.juzs[j - 1], b = S.meta.juzs[j] || { surah: 115, ayah: 1 };
  return S.meta.surahs.filter(s => s.number >= a.surah && s.number <= b.surah);
}
async function getJSONRaw(url) { for (let i = 0; i < 4; i++) { try { const r = await fetch(url); if (r.ok) return await r.json(); } catch {} await new Promise(r => setTimeout(r, 600 * (i + 1))); } throw new Error('تعذر تحميل بيانات المصحف، اتأكد من الإنترنت'); }
async function loadPage(n) {
  const c = ls.get('pgq' + n, null); if (c) return c;
  let d = null;
  try { d = await loadPageQC(n); } catch (e) { console.warn('qc page failed, fallback', e); }
  if (!d || !d.ayahs || !d.ayahs.length) d = await loadPageLegacy(n);
  ls.set('pgq' + n, d); return d;
}
// Madani page from quran.com: real per-word line numbers + uthmani tajweed markup
async function loadPageQC(n) {
  const d = await getJSONRaw(`https://api.quran.com/api/v4/verses/by_page/${n}?language=ar&words=true&word_fields=text_uthmani_tajweed,line_number&fields=verse_key&per_page=50`);
  if (!d.verses || !d.verses.length) throw new Error('empty page');
  const ayahs = d.verses.map(v => {
    const [s, a] = v.verse_key.split(':').map(Number);
    let w = v.words.filter(x => x.char_type_name === 'word').map(x => {
      const p = tjcWord(x.text_uthmani_tajweed || x.text || '');
      return { t: p.plain, html: p.html, r: p.rules, segs: p.segs, ln: x.line_number || 0 };
    }).filter(x => norm(x.t));
    if (stripBism(w.map(x => ({ plain: x.t })), s, a).length < w.length) w = w.slice(4);
    return { n: a, s, w };
  }).filter(a => a.w.length);
  return { num: n, juz: d.verses[0].juz_number || 1, surahs: [...new Set(ayahs.map(a => a.s))], ayahs };
}
async function loadPageLegacy(n) {
  const [u, t] = await Promise.all([
    getJSON(`https://api.alquran.cloud/v1/page/${n}/quran-uthmani`),
    getJSON(`https://api.alquran.cloud/v1/page/${n}/quran-tajweed`),
  ]);
  const ayahs = u.ayahs.map((a, i) => {
    let uw = a.text.split(/\s+/).filter(x => norm(x)).map(p => ({ plain: p }));
    let tw = tjAyah(t.ayahs[i].text);
    uw = stripBism(uw, a.surah.number, a.numberInSurah); tw = stripBism(tw, a.surah.number, a.numberInSurah);
    const ok = uw.length === tw.length;
    return { n: a.numberInSurah, s: a.surah.number, w: uw.map((w, k) => ({ t: w.plain, html: ok ? tw[k].html : esc(w.plain), r: ok ? tw[k].rules : [], segs: ok ? tw[k].segs : [], ln: 0 })) };
  });
  return { num: n, juz: u.ayahs[0].juz, surahs: [...new Set(u.ayahs.map(a => a.surah.number))], ayahs };
}
// ---------- model ----------
async function ensureModel() {
  if (NO_MODEL) { S.model = { state: 'off', pct: 0 }; return Promise.reject(new Error('no-model')); }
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
  if (NO_MODEL) { S.tj = { state: 'off', pct: 0 }; return Promise.reject(new Error('no-model')); }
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
  const el = $('#mstat'); if (!el) return; const m = S.model; let h = ''; const quiet = el.dataset.quiet === '1';
  if (m.state === 'off') h = '';
  else if (m.state === 'loading') h = `جاري تحميل نموذج التصحيح… ${A2(m.pct)}٪`;
  else if (m.state === 'error') h = `فشل تحميل النموذج <button class="linkbtn" id="retryModel">إعادة المحاولة</button>`;
  else if (m.state === 'ready') {
    if (!tjOn()) h = 'النموذج جاهز';
    else if (S.tj.state === 'ready') h = 'النموذج والتجويد جاهزين';
    else if (S.tj.state === 'loading') h = `جاري تحميل نموذج التجويد… ${A2(S.tj.pct)}٪`;
    else if (S.tj.state === 'error') h = `${esc(tjErrText(S.tj.msg)).slice(0, 90)} <button class="linkbtn" id="retryTj">إعادة</button>${/missing/.test(String(S.tj.msg)) && window.TasmeeNative ? ' <button class="linkbtn" id="redlTj">تحميل النماذج من الأول</button>' : ''}`;
  }
  el.innerHTML = quiet && m.state === 'ready' ? '' : h;
  const r = $('#retryModel'); if (r) r.onclick = () => { S.model.state = 'idle'; ensureModel().catch(() => {}); };
  const rt = $('#retryTj'); if (rt) rt.onclick = () => { S.tj = { state: 'idle', pct: 0 }; S.tjP = null; ensureTajweed().catch(() => {}); paintModel(); };
  const rd = $('#redlTj'); if (rd) rd.onclick = () => { try { window.TasmeeNative.redownload(); } catch {} };
}

// ---------- view helpers ----------
function sepHTML(sn) {
  return `<div class="qsep"><span>سورة ${sname(sn)}</span></div>` + (sn !== 9 ? `<div class="qbas">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</div>` : '');
}
function ayahHTML(marks, cursor, plain) {
  let g = 0;
  const word = (a, ai, w, wi) => {
    const m = plain ? null : (marks && marks[ai][wi]);
    const hid = !S.revealed && !m ? 'hidden-w' : '';
    const cur = cursor === g++ ? 'cur' : '';
    const tjn = m && m.tj && m.tj.length ? 'tjn' : '';
    // The word is rendered as ONE text run. Colouring it with inner spans would cut the run at the
    // rule boundary, and a cut inside a joined cluster tears the word apart (the kashida in
    // ٱلْكِتَٰبُ turns into a floating bar). The rule letters are painted over the word instead.
    const segs = !plain && tjOn() && w.segs && w.segs.length ? ` data-tj="${esc(JSON.stringify(w.segs))}"` : '';
    return `<span class="w ${m ? m.st : ''} ${hid} ${cur} ${tjn}"${segs}>${esc(w.t)}</span>`;
  };
  const hasLn = S.ayahs.some(a => a.w.some(w => w.ln));
  if (BREAKS !== 'printed') {
    // natural wrapping: the browser breaks where the width runs out, so every line is naturally
    // almost full and justification only has to add a hair, keeping the word gaps natural
    const secs = []; let cur = []; let prevS = null;
    const closeSec = () => { if (cur.length) secs.push(`<div class="qsec">${cur.join(' ')}</div>`); cur = []; };
    S.ayahs.forEach((a, ai) => {
      if (prevS !== null && a.s !== prevS) { closeSec(); secs.push(sepHTML(a.s)); }
      else if (prevS === null && a.n === 1 && a.s !== 1) secs.push(sepHTML(a.s));
      prevS = a.s;
      a.w.forEach((w, wi) => cur.push(word(a, ai, w, wi)));
      // the ayah mark belongs to its own last word: keep the two on the same line
      const mark = `<span class="num"><i></i><u>${A2(a.n)}</u></span>`;
      const last = cur.length - 1;
      if (last >= 0 && cur[last].startsWith('<span class="w ')) cur[last] = `<span class="wend">${cur[last]} ${mark}</span>`;
      else cur.push(mark);
    });
    closeSec();
    return `<div class="qflow">${secs.join('')}</div>`;
  }
  if (!hasLn) {
    return S.ayahs.map((a, ai) => `<span class="ay">${a.w.map((w, wi) => word(a, ai, w, wi)).join(' ')}<span class="num"><i></i><u>${A2(a.n)}</u></span></span>`).join(' ');
  }
  // real mushaf line boundaries: one .qline per printed line, and a header + basmala row
  // wherever a new surah starts, the way the printed page separates them
  const lines = []; let buf = []; let ln = null; let prevS = null;
  const flush = () => { if (buf.length) { lines.push(`<div class="qline">${buf.join(' ')}</div>`); buf = []; } };
  const sep = (sn) => {
    flush();
    lines.push(sepHTML(sn));
  };
  S.ayahs.forEach((a, ai) => {
    if (prevS !== null && a.s !== prevS) sep(a.s);
    else if (prevS === null && a.n === 1 && a.s !== 1 && ai === 0) sep(a.s);
    prevS = a.s;
    a.w.forEach((w, wi) => {
      if (w.ln && ln != null && w.ln !== ln) flush();
      if (w.ln) ln = w.ln;
      buf.push(word(a, ai, w, wi));
    });
    buf.push(`<span class="num"><i></i><u>${A2(a.n)}</u></span>`);
  });
  flush();
  return lines.join('');
}
// header strip: one surah on the page -> its name beside the juz; more than one -> the juz alone
function pageTitle() { const s = S.page ? S.page.surahs : []; return s.length === 1 ? 'سورة ' + sname(s[0]) : ''; }
function pageCard(mode) {
  const marks = mode === 'rec' && S.live ? S.live.marks : null;
  const cur = mode === 'rec' && S.live ? S.live.pos : -1;
  const pct = mode === 'rec' ? recPct() : 0;
  return `<div class="page">
  <div class="page-hd"><span>الجزء ${A2(S.page ? S.page.juz : 1)}</span>${pageTitle() ? `<button class="sn" id="sntitle" style="background:none;border:0;padding:0">· ${pageTitle()}</button>` : '<span></span>'}<button class="orn" id="setg" aria-label="الإعدادات">✳</button></div>
  <div class="qtext" id="qt" style="--qfs:${S.font}px">${ayahHTML(marks, cur, mode === 'rec')}</div>
  ${mode === 'rec' ? `<div class="progline" id="pl"><span class="pg">الصفحة ${A2(S.pageNum)}</span><span class="track"><i style="width:${pct}%"></i><b style="inset-inline-start:${pct}%"></b></span><span class="pc">${A2(pct)}٪</span></div>`
    : `<div class="page-ft"><button id="pvp" aria-label="الصفحة السابقة">›</button><span class="pg">${A2(S.pageNum)}</span><button id="pvn" aria-label="الصفحة التالية">‹</button></div>`}
  </div>`;
}
const LEG = [['غُنّة', 'ghunna'], ['إخفاء', 'ikhfa'], ['إدغام', 'idgham'], ['إقلاب', 'iqlab'], ['قلقلة', 'qalq'], ['مد', 'madd'], ['ما لا ينطق', 'silent']];
// the key shows exactly the rule kinds coloured on this page, one for one
function pageRules() {
  const set = new Set();
  if (!S.ayahs) return set;
  S.ayahs.forEach(a => a.w.forEach(w => (w.segs || []).forEach(sg => { if (sg[2] && sg[2] !== 'x') set.add(sg[2]); })));
  return set;
}
function legendHTML() {
  if (!tjOn()) return '';
  const have = pageRules(); if (!have.size) return '';
  return `<div class="legend">${LEG.filter(([, k]) => have.has(k)).map(([t, k]) => `<span>${t}<i style="background:var(--${k})"></i></span>`).join('')}</div>`;
}
function navHTML(active) {
  const t = [['hifz', 'حفظ', IC.bookmark], ['mushaf', 'مصحف', IC.book], ['mash', 'مشايخ', IC.people]];
  return `<nav class="nav">${t.map(([k, l, i]) => `<button data-go="${k}" class="${k === active ? 'on' : ''}">${i}<span>${l}</span></button>`).join('')}</nav>`;
}
function navWire() { document.querySelectorAll('.nav button').forEach(b => b.onclick = () => { stopAudio(); go(b.dataset.go); }); }
function mushafBar() {
  return `<div class="bar">
  <div class="row1"><button class="ibtn" id="fihris" aria-label="الفهرس">${IC.back}</button></div>
  <div class="tools">
    <button class="pill ${tjOn() ? '' : 'off'}" id="tjb">تجويد</button>
    <button class="ibtn ${S.night ? 'on' : ''}" id="night" aria-label="وضع ليلي">${IC.moon}</button>
    <button class="ibtn" id="fmin" aria-label="تصغير الخط">${IC.minus}</button>
    <span class="fsize">${A2(fsIdx() + 1)}</span>
    <button class="ibtn" id="fplus" aria-label="تكبير الخط" ${fsIdx() >= FS.length - 1 ? 'disabled' : ''}>${IC.plus}</button>
    <button class="ibtn ${S.revealed ? '' : 'on'}" id="eye" aria-label="إخفاء الصفحة">${S.revealed ? IC.eyeoff : IC.eye}</button>
    <button class="ibtn ${S.full ? 'on' : ''}" id="full" aria-label="ملء الشاشة">${IC.full}</button>
  </div></div>`;
}
function barWire() {
  const g = (id, f) => { const e = document.getElementById(id); if (e) e.onclick = f; };
  g('fihris', () => fihrisScreen());
  g('sntitle', () => fihrisScreen());
  g('setg', () => settingsScreen());
  g('tjb', () => { ls.set('tj', !tjOn()); repaintBar(); repaintPage(); });
  g('night', () => { S.night = !S.night; ls.set('night', S.night); document.body.classList.toggle('night', S.night); repaintBar(); });
  g('fmin', () => setFont(-1));
  g('fplus', () => setFont(1));
  g('eye', () => { S.revealed = !S.revealed; repaintBar(); if (S.live) paintLive(); else { const q = document.getElementById('qt'); if (q) q.innerHTML = ayahHTML(null, -1); } });
  g('full', () => { S.full = !S.full; document.body.classList.toggle('full', S.full); repaintBar(); });
  g('pvp', () => openPage(S.pageNum - 1));
  g('pvn', () => openPage(S.pageNum + 1));
}
// Paint the tajweed colours on top of each word without touching its text run.
// For every rule span we copy the whole word into an absolutely positioned twin and clip that
// twin to the letters of the span. The underlying word is never split, so the glyphs always join.
// Distance from a word box's top to its text baseline. A zero-height inline-block sits with its
// bottom edge on the baseline. Same font and line-height for every word, so measure it once.
const _baseCache = new Map();
function baseOffset(el) {
  const cs = getComputedStyle(el);
  const key = cs.fontSize + '|' + cs.lineHeight + '|' + cs.fontFamily;
  if (_baseCache.has(key)) return _baseCache.get(key);
  const probe = document.createElement('span');
  probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline;padding:0;margin:0;border:0';
  el.appendChild(probe);
  const off = probe.getBoundingClientRect().top - el.getBoundingClientRect().top;
  probe.remove();
  _baseCache.set(key, off);
  return off;
}
// How far above the baseline a connecting stroke (kashida) reaches, in the word's own font and
// size. Used to keep mark-only rule spans from colouring the connector under them.
const _connCache = new Map();
function connAscent(el) {
  const cs = getComputedStyle(el);
  const key = cs.fontSize + '|' + cs.fontFamily + '|' + cs.fontWeight;
  if (_connCache.has(key)) return _connCache.get(key);
  let v = 3;
  try {
    const cv = document.createElement('canvas').getContext('2d');
    cv.font = cs.font || (cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily);
    const m = cv.measureText('\u0640');
    if (m.actualBoundingBoxAscent > 0) v = m.actualBoundingBoxAscent;
  } catch (e) { /* keep the fallback */ }
  _connCache.set(key, v);
  return v;
}
function tjPaint() {
  const q = document.getElementById('qt');
  if (!q) return;
  q.querySelectorAll('.tjov').forEach(e => e.remove());
  if (!tjOn() || document.querySelector('.scr.mushaf.rec')) return;
  const jobs = [];
  q.querySelectorAll('.w[data-tj]').forEach(el => {
    if (el.classList.contains('hidden-w')) return;
    let segs; try { segs = JSON.parse(el.dataset.tj); } catch { return; }
    if (!Array.isArray(segs) || !segs.length) return;
    const tn = el.firstChild;
    if (!tn || tn.nodeType !== 3) return;
    const wr = el.getBoundingClientRect();
    if (!wr.width) return;
    const len = tn.textContent.length;
    const txt = tn.textContent;
    const MARK = /[\u064B-\u0652\u0670\u06D6-\u06ED]/;
    segs.forEach(sg => {
      let s0 = sg[0], e0 = sg[1]; const cls = sg[2];
      if (typeof s0 !== 'number' || typeof e0 !== 'number' || s0 < 0 || e0 > len || s0 >= e0 || !cls) return;
      // A rule span often starts on a kashida (the ـ in ٱلْكِتَٰبُ) or on a haraka that belongs to the
      // letter before it. Colouring those paints a bare connector bar inside the word, which is what
      // reads as a letter cut out of the word. Start the colour on the first real letter instead,
      // and when the span is only marks (the superscript alef of a madd) colour the mark itself.
      while (s0 < e0 && txt[s0] === '\u0640') s0++;
      let k = s0; while (k < e0 && MARK.test(txt[k])) k++;
      const marksOnly = k >= e0;
      if (!marksOnly) s0 = k;
      const r = document.createRange();
      r.setStart(tn, s0); r.setEnd(tn, e0);
      [...r.getClientRects()].forEach(rc => {
        if (rc.width < 0.4) return;
        // A mark-only span sits in the same column as the letters under it, so clipping the whole
        // word to that column paints their ink too: on a kashida the connector shows up as a loose
        // dash inside the word. Stop the colour just above the connector stroke.
        const bottom = marksOnly
          ? Math.max(0, wr.bottom - (wr.top + baseOffset(el) - connAscent(el) - 2))
          : Math.max(0, wr.bottom - rc.bottom - 2);
        jobs.push({ el, cls, text: tn.textContent, marksOnly, top: Math.max(0, rc.top - wr.top - 2), bottom,
          left: Math.max(0, rc.left - wr.left - 0.6), right: Math.max(0, wr.right - rc.right - 0.6) });
      });
    });
  });
  jobs.forEach(j => {
    const s = document.createElement('span');
    s.className = 'tjov tj-' + j.cls;
    s.setAttribute('aria-hidden', 'true');
    s.textContent = j.text;
    s.style.clipPath = `inset(${j.top.toFixed(2)}px ${j.right.toFixed(2)}px ${j.bottom.toFixed(2)}px ${j.left.toFixed(2)}px)`;
    j.el.appendChild(s);
  });
}
function repaintBar() { const b = document.querySelector('.bar'); if (b) { b.outerHTML = mushafBar(); barWire(); } }
// redraw the page text and the tajweed key in place (after the تجويد switch)
function repaintPage() {
  const scr = document.querySelector('.scr.mushaf');
  const q = document.getElementById('qt');
  if (q) { q.innerHTML = scr && scr.classList.contains('rec') && S.live ? ayahHTML(S.live.marks, S.live.pos, true) : ayahHTML(null, -1); fitOnce(); }
  const lg = document.querySelector('.legend'); const h = legendHTML();
  if (lg) { if (h) lg.outerHTML = h; else lg.remove(); }
  else if (h) { const mic = document.querySelector('.scr.mushaf .microw'); if (mic) mic.insertAdjacentHTML('beforebegin', h); }
}
function setFont(d) { const i = Math.max(0, Math.min(FS.length - 1, fsIdx() + d)); S.font = FS[i]; ls.set('font', S.font); const q = document.getElementById('qt'); if (q) { q.style.setProperty('--qfs', S.font + 'px'); fitLines(); } repaintBar(); }

// ---------- mushaf ----------
async function openPage(n, opt = {}) {
  n = Math.max(1, Math.min(604, n));
  if (n === S.pageNum && S.page && !opt.force) { mushafScreen(); return; }
  stopAudio();
  app.innerHTML = `<div class="scr mushaf">${mushafBar()}<div class="page"><div class="cap" style="margin:auto">جاري فتح صفحة ${A2(n)}…</div></div></div>`;
  barWire();
  let d; try { [d] = await Promise.all([loadPage(n), loadMeta()]); } catch (e) {
    app.innerHTML = `<div class="scr mushaf">${mushafBar()}<div class="card"><div class="cap">${e.message}</div><button class="btn" id="rt" style="margin-top:10px">حاول تاني</button></div>${navHTML('mushaf')}</div>`;
    barWire(); navWire(); document.getElementById('rt').onclick = () => openPage(n, { force: true }); return;
  }
  S.page = d; S.pageNum = n; S.ayahs = d.ayahs; S.curSurah = d.surahs[0]; S.revealed = true; S.full = false;
  document.body.classList.remove('full');
  ls.set('page', n); S.tab = 'mushaf';
  mushafScreen();
}
function mushafScreen() {
  if (!S.page) { openPage(S.pageNum, { force: true }); return; }
  app.innerHTML = `<div class="scr mushaf">
  ${mushafBar()}
  ${pageCard('read')}
  ${legendHTML()}
  <div class="microw"><button class="mic" id="mic" aria-label="ابدأ التسميع">${IC.mic}</button><button class="lvlchip" id="lvl">${LVLN[LVL()]}</button></div>
  <div class="cap" id="mstat" data-quiet="1"></div>
  ${navHTML('mushaf')}
  </div>`;
  barWire(); navWire(); paintModel(); fitOnce();
  document.getElementById('mic').onclick = () => openRec();
  document.getElementById('lvl').onclick = cycleLevel;
}
function cycleLevel() { const l = LVL() % 3 + 1; ls.set('lvl', l); const e = document.getElementById('lvl'); if (e) e.textContent = LVLN[l]; }
function go(t) { ({ mushaf: () => openPage(S.pageNum), hifz: hifzScreen, mash: mashScreen })[t](); window.scrollTo(0, 0); }

// ---------- index ----------
async function fihrisScreen() {
  stopAudio();
  app.innerHTML = `<div class="scr">${simpleBar('اختيار السورة والصفحة')}<div class="card"><div class="cap" style="margin:20px">جاري تحميل الفهرس…</div></div></div>`;
  backWire();
  try { await loadMeta(); } catch (e) {
    app.innerHTML = `<div class="scr">${simpleBar('اختيار السورة والصفحة')}<div class="card"><div class="cap">${e.message}</div></div>${navHTML('mushaf')}</div>`;
    backWire(); navWire(); return;
  }
  if (S.fihJuz == null) S.fihJuz = S.page ? S.page.juz : 1;
  if (S.fihSel == null) S.fihSel = S.pageNum;
  const tab = S.fihTab || 'surah';
  const rows = S.meta.surahs.map(s => {
    const sp = surahStartPage(s.number);
    const here = S.page && S.page.surahs.includes(s.number);
    return `<button class="srow2 ${here ? 'on' : ''}" data-p="${sp}">
      <span class="n">${A2(s.number)}</span>
      <span class="nm"><b>${s.name.replace(/^سُورَةُ\s*/, '')}</b><span>${s.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} · ${A2(s.numberOfAyahs)} آية</span></span>
      ${here ? `<span class="here">أنت هنا · صفحة ${A2(S.pageNum)}</span>` : `<span class="pgno">${A2(sp)}</span>`}
      </button>`;
  }).join('');
  const selList = S.meta.surahs.filter(s => surahStartPage(s.number) <= S.fihSel && (S.fihSel < surahStartPage(s.number + 1) || s.number === 114));
  const selSur = selList[selList.length - 1] || S.meta.surahs[0];
  const WIN = 7;
  let j0 = Math.max(1, Math.min(31 - WIN, S.fihJuz - 3));
  const juzChips = []; for (let j = j0; j < j0 + WIN; j++) juzChips.push(`<button class="jchip ${j === S.fihJuz ? 'on' : ''}" data-j="${j}">${A2(j)}</button>`);
  let pa = Math.max(1, S.fihSel - 3), pb = pa + WIN - 1; if (pb > 604) { pb = 604; pa = pb - (WIN - 1); }
  const pChips = []; for (let p = pa; p <= pb; p++) pChips.push(`<button class="pchip ${p === S.fihSel ? 'on' : ''}" data-p="${p}">${A2(p)}</button>`);
  const juzRows = S.meta.juzs.map((_, i) => `<button class="srow2 ${i + 1 === S.fihJuz ? 'on' : ''}" data-j="${i + 1}"><span class="n">${A2(i + 1)}</span><span class="nm"><b>الجزء ${A2(i + 1)}</b><span>يبدأ في صفحة ${A2(juzStartPage(i + 1))}</span></span><span class="pgno">${A2(juzStartPage(i + 1))}</span></button>`).join('');
  // every page of the mushaf, so the الصفحات tab is a page list and not a copy of the surah list
  const pgRows = S.meta.pages.map((r, i) => `<button class="srow2 ${i + 1 === S.fihSel ? 'on' : ''}" data-p="${i + 1}"><span class="n">${A2(i + 1)}</span><span class="nm"><b>صفحة ${A2(i + 1)}</b><span>${sname(r.surah)} · آية ${A2(r.ayah)}</span></span><span class="pgno">${A2(i + 1)}</span></button>`).join('');
  app.innerHTML = `<div class="scr fih">
  ${simpleBar('اختيار السورة والصفحة')}
  <div class="seg" id="tabs"><button data-t="surah" class="${tab === 'surah' ? 'on' : ''}">السور</button><button data-t="juz" class="${tab === 'juz' ? 'on' : ''}">الأجزاء</button><button data-t="page" class="${tab === 'page' ? 'on' : ''}">الصفحات</button></div>
  ${tab === 'surah' ? `<div class="fsearch"><input id="fq" type="search" placeholder="دور على سورة بالاسم أو الرقم" autocomplete="off"></div>` : ''}
  <div class="flabel">الجزء</div>
  <div class="chips7">${juzChips.join('')}</div>
  <div class="card flist" id="flist">${tab === 'juz' ? juzRows : tab === 'page' ? pgRows : rows}</div>
  <div class="card fpage">
    <div class="flabel in">صفحات سورة ${selSur.name.replace(/^سُورَةُ\s*/, '')}</div>
    <div class="chips7">${pChips.join('')}</div>
  </div>
  <div class="fcta"><button class="btn" id="goP">انتقل إلى صفحة ${A2(S.fihSel)}</button></div>
  </div>`;
  backWire();
  const fl = document.getElementById('flist'), onr = fl && fl.querySelector('.srow2.on');
  if (fl && onr) { const rt2 = onr.offsetTop, rh = onr.offsetHeight, vh = fl.clientHeight; if (rt2 < fl.scrollTop || rt2 + rh > fl.scrollTop + vh) fl.scrollTop = Math.max(0, rt2 - vh / 2 + rh / 2); }
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => { S.fihTab = b.dataset.t; fihrisScreen(); });
  const fq = document.getElementById('fq');
  if (fq) fq.oninput = () => {
    const v = fq.value.trim(); const nv = norm(v); const av = v.replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[+d]);
    document.querySelectorAll('#flist .srow2').forEach(r => {
      const nm = norm((r.querySelector('b') || {}).textContent || ''); const nu = (r.querySelector('.n') || {}).textContent || '';
      r.style.display = !v || nm.includes(nv) || nu === av || nu === v ? '' : 'none';
    });
  };
  document.querySelectorAll('.jchip').forEach(b => b.onclick = () => { S.fihJuz = +b.dataset.j; S.fihSel = juzStartPage(S.fihJuz); fihrisScreen(); });
  document.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { S.fihSel = +b.dataset.p; fihrisScreen(); });
  document.getElementById('goP').onclick = () => { const p = S.fihSel; S.fihSel = null; openPage(p); };
}

function resetLive() {
  const flat = S.ayahs.flatMap((a, ai) => a.w.map((w, wi) => ({ ai, wi, t: w.t })));
  S.live = { flat, marks: S.ayahs.map(a => a.w.map(() => null)), pos: 0, heard: [], queue: Promise.resolve(), pending: 0 };
}
function feedAdd(kind, html) { const L = S.live; if (!L) return; (L.feed = L.feed || []).push({ kind, html }); paintFeed(); if (kind === 'bad') { try { navigator.vibrate && navigator.vibrate(60); } catch {} } }
function paintFeed() { const el = $('#feed'); if (!el || !S.live) return; const f = (S.live.feed || []).slice(-4); el.innerHTML = f.map(x => `<div class="fi ${x.kind}">${x.html}</div>`).join(''); }
function paintLive() { const el = $('#qt'); if (el) el.innerHTML = ayahHTML(S.live.marks, S.live.pos); fitLines(); const c = el && el.querySelector('.cur'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); const pl = $('#pl'); if (pl) pl.innerHTML = `<span class="pg">الصفحة ${A2(S.pageNum)}</span><span class="track"><i style="width:${recPct()}%"></i><b style="inset-inline-start:${recPct()}%"></b></span><span class="pc">${A2(recPct())}٪</span>`; }
// shrink the page font just enough that the widest printed line fits the card
// ---- kashida justification -------------------------------------------------
// The printed mushaf fills a short line by lengthening the joins inside its words, never by
// widening the gaps between them. A word that carries a tajweed colour break is left alone (its
// painted overlay is measured against the original text), and the last word of a line is never
// stretched, so no line ends on a long tail.
const KJOIN = new Set('بتثجحخسشصضطظعغفقكلمنهيئى'.split(''));
const KMARK = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/;
let _kwCache = { key: '', w: 0 };
function kashidaWidth(q) {
  const cs = getComputedStyle(q);
  const key = cs.fontSize + '|' + cs.fontFamily + '|' + cs.lineHeight;
  if (_kwCache.key === key && _kwCache.w) return _kwCache.w;
  const box = document.createElement('span');
  box.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font:inherit';
  box.textContent = 'بب';
  q.appendChild(box);
  const two = box.getBoundingClientRect().width;
  box.textContent = 'بـب';
  const three = box.getBoundingClientRect().width;
  box.remove();
  const w = Math.max(1.5, three - two);
  _kwCache = { key, w };
  return w;
}
function kashidaPoints(base, pts, count) {
  if (count <= 0 || !pts.length) return [];
  const take = Math.min(count, pts.length);
  const step = Math.max(1, Math.floor(pts.length / take));
  const chosen = new Set();
  for (let i = 0; i < pts.length && chosen.size < take; i += step) chosen.add(pts[i]);
  for (let i = 0; i < pts.length && chosen.size < take; i++) chosen.add(pts[i]);
  return [...chosen].sort((a, b) => a - b);
}
function kashidaText(base, pts, count) {
  if (count <= 0 || !pts.length) return base;
  const chosen = new Set(kashidaPoints(base, pts, count));
  let out = ''; let last = -9;
  for (let i = 0; i < base.length; i++) {
    if (chosen.has(i) && i - last > 1) { out += '\u0640'; last = i; }
    out += base[i];
  }
  return out;
}
function justifyKashida() {
  const q = document.getElementById('qt');
  if (!q) return;
  const cs = getComputedStyle(q);
  const avail = q.clientWidth - (parseFloat(cs.paddingInlineStart) || 0) - (parseFloat(cs.paddingInlineEnd) || 0);
  if (!avail || avail < 40) return;
  const fs = parseFloat(cs.fontSize) || 19;
  const GAP_MIN = 0.25 * fs, GAP_MAX = 0.45 * fs;
  const KW = kashidaWidth(q);
  q.querySelectorAll('.qline').forEach(ln => {
    const kids = [...ln.children];
    if (kids.length < 2) return;
    kids.forEach(k => {
      if (k.dataset.ot == null && k.classList.contains('w') && k.firstChild && k.firstChild.nodeType === 3) k.dataset.ot = k.firstChild.textContent;
      if (k.dataset.ot != null && k.firstChild && k.firstChild.nodeType === 3 && k.firstChild.textContent !== k.dataset.ot) k.firstChild.textContent = k.dataset.ot;
    });
    const n = kids.length - 1;
    const width = () => kids.reduce((a, k) => a + k.getBoundingClientRect().width, 0);
    const maxGrow = n * (GAP_MAX - GAP_MIN);
    let free = avail - (width() + n * GAP_MIN);
    // the word gap carries the line first; kashida is only a last resort
    if (free > maxGrow) {
      // at most two words on a line, at most two tatweels each, never the last word, never a word
      // that carries a tajweed colour (a filler must not end up inside a coloured letter)
      const cands = [];
      kids.forEach((k, i) => {
        if (!k.classList.contains('w') || k.dataset.tj) return;
        if (i === kids.length - 1) return;
        const t = k.firstChild;
        if (!t || t.nodeType !== 3) return;
        const base = t.textContent;
        if (!base || base.length < 3) return;
        const pts = [];
        for (let p = 1; p < base.length; p++) {
          const ch = base[p];
          if (KMARK.test(ch) || ch === '\u0640') continue;
          let b = p - 1;
          while (b >= 0 && (KMARK.test(base[b]) || base[b] === '\u0640')) b--;
          if (b >= 0 && KJOIN.has(base[b])) pts.push(p);
        }
        if (pts.length >= 2) cands.push({ t, base, pts });
      });
      cands.sort((a, b) => b.pts.length - a.pts.length);
      let left = Math.min(4, Math.ceil((free - maxGrow) / KW));
      for (const c of cands) {
        if (left <= 0) break;
        if (cands.indexOf(c) >= 2) break;
        const take = Math.min(2, left, c.pts.length);
        c.t.textContent = kashidaText(c.base, c.pts, take);
        left -= take;
      }
      free = avail - (width() + n * GAP_MIN);
    }
    if (free < 0) { ln.style.justifyContent = 'flex-start'; ln.style.columnGap = '0px'; return; }
    if (free <= maxGrow) {
      ln.style.justifyContent = 'space-between';
      ln.style.columnGap = GAP_MIN.toFixed(2) + 'px';
    } else {
      // still short: keep the gaps at their widest and let the line end a little early
      ln.style.justifyContent = 'flex-start';
      ln.style.columnGap = GAP_MAX.toFixed(2) + 'px';
    }
  });
}
function resetKashida(q) {
  q.querySelectorAll('.w').forEach(k => {
    if (k.dataset.ot != null && k.firstChild && k.firstChild.nodeType === 3 && k.firstChild.textContent !== k.dataset.ot) k.firstChild.textContent = k.dataset.ot;
    // a shifted colour offset must go back too, or a second fit pass shifts it again
    if (k.dataset.otj != null) { k.dataset.tj = k.dataset.otj; delete k.dataset.otj; }
  });
}
// ---- reflow kashida: absorb an over-wide justified gap inside the words of that line only ----
// A line that natural wrapping leaves short gets stretched by the browser's justify, and a short
// line ends up with its words floating. Filling that gap with kashida keeps both edges flush while
// the space between the words stays inside the band the page is allowed.
function lineKids(sec) { return [...sec.children].filter(e => e.classList.contains('w') || e.classList.contains('wend')); }
function secRows(sec) {
  const rows = [];
  lineKids(sec).forEach(el => {
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    const c = r.top + r.height / 2;
    const last = rows[rows.length - 1];
    if (last && Math.abs(last.c - c) < 12) { last.els.push(el); last.c = (last.c + c) / 2; }
    else rows.push({ c, els: [el] });
  });
  return rows;
}
function kashPoints(base) {
  const pts = [];
  for (let p = 1; p < base.length; p++) {
    const ch = base[p];
    if (KMARK.test(ch) || ch === '\u0640') continue;
    let b = p - 1;
    while (b >= 0 && (KMARK.test(base[b]) || base[b] === '\u0640')) b--;
    if (b >= 0 && KJOIN.has(base[b])) pts.push(p);
  }
  return pts;
}
// A line that natural wrapping leaves short must not ship with its words floating: a ragged line
// dents the block against two flush neighbours, and wide gaps are the defect the sheikh reported.
// So kashida may go inside a word that carries a tajweed colour (the colour offsets are shifted by
// the inserted character, so every colour stays on the letter it is on now) and into the last word
// on the line. The elongation is spread across the words, the way a printed line is filled.
function kashOver(q) {
  const cs = getComputedStyle(q);
  const avail = q.clientWidth - (parseFloat(cs.paddingInlineStart) || 0) - (parseFloat(cs.paddingInlineEnd) || 0);
  const fs = parseFloat(cs.fontSize) || 19;
  let over = 0;
  q.querySelectorAll('.qsec').forEach(sec => {
    const rows = secRows(sec);
    rows.forEach((row, i) => {
      if (i === rows.length - 1 || row.els.length < 2) return;
      const W = row.els.reduce((a, k) => a + k.getBoundingClientRect().width, 0);
      if ((avail - W) / (row.els.length - 1) > 0.45 * fs) over++;
    });
  });
  return over;
}
// Kashida converges on the layout as it finally renders: measure, widen, re-measure, up to three passes.
function kashidaSettle(q) {
  const run = () => {
    for (let pass = 0; pass < 3; pass++) {
      tjPaint();
      const h0 = q.scrollHeight;
      q.dataset.kash = JSON.stringify(kashidaReflow(q, pass > 0));
      if (!kashOver(q) && (pass > 0 || q.scrollHeight === h0)) break;
    }
  };
  run();
}
const KASH_TJ = true;             // allow kashida in a coloured word, and in the last word on a line
const KASH_WORDS = KASH_TJ ? 4 : 2; // words per line that may take kashida
function kashidaReflow(q, keep) {
  if (!keep) resetKashida(q);   // first pass starts from the untouched line; later passes build on it
  const cs = getComputedStyle(q);
  const avail = q.clientWidth - (parseFloat(cs.paddingInlineStart) || 0) - (parseFloat(cs.paddingInlineEnd) || 0);
  const fs = parseFloat(cs.fontSize) || 19;
  const log = [];
  if (!avail || avail < 40) return log;
  const HI = 0.45 * fs, TARGET = 0.40 * fs;
  q.querySelectorAll('.qsec').forEach((sec, si) => {
    const rows = secRows(sec);
    rows.forEach((row, i) => {
      if (i === rows.length - 1) return;            // the last row of a section is not justified
      const kids = row.els;
      const n = kids.length - 1;
      if (n < 1) return;
      const wOf = () => kids.reduce((a, k) => a + k.getBoundingClientRect().width, 0);
      let gap = (avail - wOf()) / n;
      if (gap <= HI) return;
      const before = +(gap / fs).toFixed(2);
      // at most two words on the line, never the last word, never a word carrying a tajweed colour
      const cands = [];
      kids.forEach((k, idx) => {
        if (idx === kids.length - 1 && !KASH_TJ) return;
        const w = k.classList.contains('w') ? k : k.querySelector('.w');
        if (!w || (w.dataset.tj && !KASH_TJ)) return;
        const t = w.firstChild;
        if (!t || t.nodeType !== 3) return;
        const base = t.textContent;
        if (!base || base.length < 3) return;
        const pts = kashPoints(base);
        if (!pts.length) return;
        cands.push({ w, t, n: pts.length });
      });
      if (!cands.length) { log.push({ si, i, before, after: before, words: 0, kash: 0, why: 'no plain word' }); return; }
      cands.sort((a, b) => b.n - a.n);
      let used = 0, kash = 0;
      outer: for (const c of cands) {
        if (used >= KASH_WORDS) break;
        used++;
        for (let step = 0; step < 2; step++) {
          const base = c.t.textContent;
          if (c.w.dataset.ot == null) c.w.dataset.ot = base;
          const pts = kashPoints(base);
          if (!pts.length) break;
          if ((base.match(/\u0640/g) || []).length >= 2) break;   // never more than two tatweels in a word
          const clean = pts.filter(p => base[p - 1] !== '\u0640' && base[p + 1] !== '\u0640');
          const use = clean.length ? clean : pts;
          const p = use[Math.floor(use.length / 2)];
          if (c.w.dataset.tj && c.w.dataset.otj == null) c.w.dataset.otj = c.w.dataset.tj;
          if (c.w.dataset.tj) {
            // keep every tajweed colour on the letter it is on now: a character inserted at p shifts
            // every index at or after it
            try { const segs = JSON.parse(c.w.dataset.tj); c.w.dataset.tj = JSON.stringify(segs.map(sg => [sg[0] >= p ? sg[0] + 1 : sg[0], sg[1] > p ? sg[1] + 1 : sg[1], sg[2]])); } catch (e) {}
          }
          c.t.textContent = base.slice(0, p) + '\u0640' + base.slice(p);
          kash++;
          gap = (avail - wOf()) / n;
          if (gap <= TARGET) break outer;
        }
      }
      log.push({ si, i, before, after: +(gap / fs).toFixed(2), words: used, kash, why: gap > HI ? (used >= 2 ? 'two-word cap' : 'join points used up') : 'fixed' });
    });
  });
  return log;
}
// A section must not end on a row of one or two words: widen that section's own word gaps a little
// so the short tail is pulled up, and only that section pays for it.
function secLines(sec) {
  const items = [...sec.querySelectorAll('.w, .wend')];
  const rows = [];
  items.forEach(el => {
    const r = el.getBoundingClientRect();
    const key = Math.round(r.top);
    const last = rows[rows.length - 1];
    if (last && Math.abs(last.top - key) <= 4) last.n++;
    else rows.push({ top: key, n: 1 });
  });
  return rows;
}
function widowFix(q) {
  const out = [];
  q.querySelectorAll('.qsec').forEach(sec => {
    sec.style.wordSpacing = '0px';
    const em = parseFloat(getComputedStyle(sec).fontSize) || 20;
    const cap = 0.34 * em;
    for (let i = 0; i < 24; i++) {
      const rows = secLines(sec);
      if (rows.length < 2) break;
      const tail = rows[rows.length - 1].n;
      if (tail >= 3) break;
      const ws = parseFloat(getComputedStyle(sec).wordSpacing) || 0;
      if (ws >= cap) break;
      sec.style.wordSpacing = Math.min(cap, ws + 0.02 * em).toFixed(2) + 'px';
    }
    const rows = secLines(sec);
    out.push({ tail: rows.length ? rows[rows.length - 1].n : 0, rows: rows.length, ws: +(parseFloat(getComputedStyle(sec).wordSpacing) || 0).toFixed(2) });
  });
  return out;
}
// The fitted size must be a pure function of the page and the viewport: one fit per render, against
// the real face, and nothing that re-fits it afterwards. If the face never arrives, fit once
// against the fallback and leave it, rather than fitting twice.
function faceInPlay() {
  // a promise that the bytes arrived is not the same as the face being laid out: compare a fixed
  // string in the real face against a fallback and only trust the number when they differ
  const box = document.createElement('span');
  box.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:nowrap;font-size:40px';
  box.textContent = 'بسم الله الرحمن الرحيم';
  document.body.appendChild(box);
  box.style.fontFamily = '"Amiri Quran"';
  const real = box.getBoundingClientRect().width;
  box.style.fontFamily = 'monospace';
  const fallback = box.getBoundingClientRect().width;
  box.remove();
  return { real: +real.toFixed(1), fallback: +fallback.toFixed(1), ok: Math.abs(real - fallback) > 0.5 };
}
function fitOnce() {
  const q = document.getElementById('qt');
  if (!q || q.dataset.fitted === '1') return;
  q.dataset.fitted = '1';   // one shot: nothing fits this page again
  const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  (async () => {
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) {}
    for (let i = 0; i < 10; i++) {
      await frame();
      if (faceInPlay().ok) { fitLines(); const el = document.getElementById('qt'); if (el) el.dataset.ready = '1'; return; }
    }
    const pr = faceInPlay();
    const el = document.getElementById('qt');
    if (el) { el.dataset.fontfail = JSON.stringify(pr); }
    fitLines();               // the face never arrived: one fit on the fallback, and the page records it
    if (el) el.dataset.ready = '1';
  })();
}
function fitLines() {
  const q = document.getElementById('qt'); if (!q) return;
  resetKashida(q);
  if (BREAKS !== 'printed' && q.querySelector('.qflow')) {
    // fill the card top to bottom: the largest type whose wrapped text still fits the height
    const recMode2 = !!document.querySelector('.scr.mushaf.rec');
    const LH = recMode2 ? 1.62 : 1.78;
    let lo = 11, hi = 40, best = 11;
    for (let it = 0; it < 14; it++) {
      const mid = (lo + hi) / 2;
      q.style.setProperty('--qfs', mid.toFixed(2) + 'px');
      q.style.setProperty('--qlh', (mid * LH).toFixed(2) + 'px');
      if (q.scrollHeight <= q.clientHeight + 0.5) { best = mid; lo = mid; } else hi = mid;
    }
    q.style.setProperty('--qfs', best.toFixed(2) + 'px');
    q.style.setProperty('--qlh', (best * LH).toFixed(2) + 'px');
    let wid = widowFix(q);
    // widow control's wider gaps cost height, and the fit chose the size before it ran: step the
    // size down until the page really fits the card, re-running widow control at each step, and
    // keep the largest size that fits
    for (let g = 0; g < 8 && q.scrollHeight > q.clientHeight + 0.5 && best - 1 >= 11; g++) {
      best -= 1;
      q.style.setProperty('--qfs', best.toFixed(2) + 'px');
      q.style.setProperty('--qlh', (best * LH).toFixed(2) + 'px');
      wid = widowFix(q);
    }
    // no dead band at the foot: give the leftover height back to the line pitch
    const LHn = Math.max(1, Math.round(q.scrollHeight / (best * LH)));
    const slack = q.clientHeight - q.scrollHeight;
    if (slack > 0 && slack < best * LH * 2) q.style.setProperty('--qlh', ((best * LH) + slack / LHn).toFixed(2) + 'px');
    q.dataset.wid = JSON.stringify(wid);
    kashidaSettle(q);
    for (let g = 0; g < 8 && q.scrollHeight > q.clientHeight + 0.5 && best - 1 >= 11; g++) {
      best -= 1;
      q.style.setProperty('--qfs', best.toFixed(2) + 'px');
      q.style.setProperty('--qlh', (best * LH).toFixed(2) + 'px');
      wid = widowFix(q);
      kashidaSettle(q);
    }
    tjPaint();
    return;
  }
  // r8 proportion: the mushaf text sits at half the slider value (30 -> 15px), same line pitch as the mockup
  const recMode = !!document.querySelector('.scr.mushaf.rec');
  // the page is fitted to the card, so the slider is a zoom on that fitted size: 1.00 at the top
  // of the range (the approved look) down to 0.80. A fixed base keeps the fit itself stable.
  const base = Math.max(12, Math.round(30 * MUSHAF_K * (recMode ? 0.82 : 1)));
  q.style.setProperty('--qfs', base + 'px');
  let minR = 1;
  const cw = q.clientWidth;
  if (cw > 0) q.querySelectorAll('.qline').forEach(l => {
    const pw = l.style.width; l.style.width = 'max-content';
    const w = l.getBoundingClientRect().width; l.style.width = pw;
    if (w > cw + 0.5) minR = Math.min(minR, cw / w);
  });
  // let the page grow to fill the line width like r8 does: smaller word gaps, denser line
  const grow = Math.min(Math.max(minR, 1), 1.09);
  q.style.setProperty('--qfs', Math.max(12, Math.floor(base * Math.min(minR, grow) * ZOOM[fsIdx()])) + 'px');
  // the page must fill the card: the line pitch follows the card height (0.82 is the r8 proportion
  // at 364x765), never a fixed 30.33px, so no dead band appears on taller screens
  const pt = parseFloat(getComputedStyle(q).paddingTop) || 0;
  const avail = q.clientHeight - pt;
  if (avail > 0) {
    const rows = q.children.length || 15;
    const fs = parseFloat(getComputedStyle(q).fontSize) || 19;
    // fill the card: pitch = available height / printed lines, clamped so lines never collide
    const fit = avail / rows;
    const cap = recMode ? 35 : fs * 2.9;
    q.style.setProperty('--qlh', Math.max(fs * 1.25, Math.min(cap, fit)).toFixed(2) + 'px');
    // the first pass can run before the card has its final height: measure once more after layout settles
    if (!q.dataset.lhfix) { q.dataset.lhfix = '1'; setTimeout(() => { q.dataset.lhfix = ''; if (document.getElementById('qt')) fitLines(); }, 280); }
  }
  // the surah header and basmala rows cost text lines: if the page no longer fits the card,
  // step the type down until it does, then let the kashida fill what is left
  for (let g = 0; g < 24 && q.scrollHeight > q.clientHeight + 1; g++) {
    const cur = parseFloat(getComputedStyle(q).fontSize) || 19;
    if (cur <= 12) break;
    q.style.setProperty('--qfs', Math.max(12, Math.floor(cur) - 1) + 'px');
    const rows2 = q.children.length || 15;
    const avail2 = q.clientHeight - (parseFloat(getComputedStyle(q).paddingTop) || 0);
    const fs2 = parseFloat(getComputedStyle(q).fontSize) || 19;
    if (avail2 > 0) q.style.setProperty('--qlh', Math.max(fs2 * 1.25, Math.min(fs2 * 2.9, avail2 / rows2)).toFixed(2) + 'px');
  }
  justifyKashida();
  tjPaint();
}
let __fr = 0;
addEventListener('resize', () => { clearTimeout(__fr); __fr = setTimeout(fitLines, 120); });
addEventListener('orientationchange', () => { clearTimeout(__fr); __fr = setTimeout(fitLines, 250); });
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
  if (NO_MODEL) { const c = $('#cap'); if (c) c.textContent = 'التصحيح بالصوت هيشتغل بعد ما نخلّص الشكل'; return; }
  if (!WMODE && S.model.state !== 'ready') { const c = $('#cap'); if (c) c.textContent = 'استنى النموذج يخلص تحميل الأول…'; ensureModel().catch(() => {}); return; }
  resetLive();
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
  stopAudio(); S.rec = { stream, ac, sp, flush: wflush || flush, mr, state: 'recording' }; S.t0 = Date.now(); recScreen();
  paintLive(); paintStatus();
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

// ---------- recitation ----------
function recPct() {
  const L = S.live; if (!L || !L.flat || !L.flat.length) return 0;
  let ok = 0; L.marks.forEach(r => r.forEach(m => { if (m && (m.st === 'ok' || m.st === 'close')) ok++; }));
  return Math.round(100 * ok / L.flat.length);
}
// the recitation screen is reachable without the audio model: the mic on المصحف opens it,
// the audio line sits where the recitation status sits, and إنهاء shows whatever the session produced
const REC_CAP = 'التصحيح بالصوت هيشتغل بعد ما نخلّص الشكل';
function openRec() {
  if (!S.page) { openPage(S.pageNum, { force: true }); return; }
  stopAudio(); stopStream(); resetLive(); S.rec = null;
  recScreen(); window.scrollTo(0, 0);
}
function recScreen() {
  const rec = !!S.rec;
  app.innerHTML = `<div class="scr mushaf rec">
  ${mushafBar()}
  ${pageCard('rec')}
  <div class="feed" id="feed" style="min-height:0"></div>
  <div class="microw" style="justify-content:center;gap:30px">
    <button class="mic ${rec ? 'rec' : ''}" id="mic" aria-label="${rec ? 'إنهاء' : 'ابدأ'}">${IC.mic}</button>
    <button class="lvlchip" id="lvl">${LVLN[LVL()]}</button>
    <button class="endpill ${rec ? 'on' : ''}" id="stop">إنهاء<span class="sq"></span></button>
  </div>
  <div class="cap recnote" id="cap">${NO_MODEL && !rec ? REC_CAP : ''}</div>
  </div>`;
  barWire(); paintModel(); paintFeed(); fitOnce();
  // the chevron means back: from التسميع it returns to المصحف, where the mic was tapped
  const bk = document.getElementById('fihris'); if (bk) bk.onclick = () => mushafScreen();
  document.getElementById('mic').onclick = () => { if (S.rec) stopRec(); else if (!NO_MODEL) startRec(); };
  document.getElementById('lvl').onclick = cycleLevel;
  const st = document.getElementById('stop'); if (st) st.onclick = () => { if (S.rec) stopRec(); else showResult(); };
}
function paintStatus() {
  const c = document.getElementById('cap'); if (!c || !S.rec) return;
  const L = S.live;
  c.textContent = `بسمّع… ${A2(Math.floor((Date.now() - S.t0) / 1000))} ث${L.pending ? ' (بصحّح…)' : ''}`;
}
function stopAudio() { if (S.audio) { try { S.audio.pause(); } catch {} S.audio = null; } S.player = null; }

// ---------- result ----------
function errTag(m, w) {
  if (m.st === 'missing') return 'كلمة ناقصة';
  const e = norm(w.t), h = norm(m.heard || '');
  if (h && e.startsWith(h) && e.length > h.length) return 'كلمة ناقصة';
  if (/[ءأإؤئ]/.test(w.t) && h && !/[ءأإؤئ]/.test(h)) return 'الهمزة';
  if (h && e.replace(/[اويى]/g, '') === h.replace(/[اويى]/g, '') && /[اويى]/.test(e)) return 'حرف المد';
  if (m.tj && m.tj.length) return m.tj[0].kind === 'harakah' ? 'الحركة' : 'الحرف';
  return 'الحرف';
}
// Arabic-only text: strips latin fragments, turns digits into Arabic-Indic, collapses gaps.
function noteClean(s) {
  return String(s || '')
    .replace(/[A-Za-z]+/g, ' ')
    .replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d])
    .replace(/[\u200B-\u200F\u202A-\u202E]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([،.:])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
// Bare word: no harakat/tatweel so a clipped glyph can never land in the note.
function noteWord(t) { return noteClean(String(t || '').replace(/[\u064B-\u0652\u0670\u06D6-\u06ED\u0640\u200C\u200D\u08D3-\u08FF]/g, '')); }
function sheikhNote(items) {
  const list = Array.isArray(items) ? items.filter(x => x && x.a && x.w) : [];
  if (!list.length) return noteClean('ما شاء الله، مفيش أخطاء ظاهرة في التسميع ده. كمّل على نفس المستوى، وسمّع لشيخك للتأكيد.');
  const ayahs = [...new Set(list.map(x => x.a.n))].slice(0, 2);
  const w0 = noteWord(list[0].w.t);
  const rest = list.length - 1;
  const restTxt = rest === 0 ? '' : rest === 1 ? '، وكمان كلمة تانية' : rest === 2 ? '، وكمان كلمتين تانيتين' : '، وكمان ' + A2(rest) + ' كلمات تانية';
  const parts = [];
  parts.push('أعد ' + (ayahs.length > 1 ? 'الآيات ' : 'الآية ') + ayahs.map(n => A2(n)).join(' و ') + ' ببطء، وانتبه لـ«' + w0 + '»' + restTxt + '.');
  const tj = list.filter(x => x.m && x.m.tj && x.m.tj.length)[0];
  if (tj) {
    const kind = noteWord(String((tj.m.tj[0] && tj.m.tj[0].text) || '').split(':')[0]);
    const word = noteWord(tj.w.t);
    if (kind && word) parts.push('وخد بالك من ' + kind + ' في «' + word + '».');
  }
  parts.push('والتقدير تقريبي من التطبيق، والمراجعة مع شيخك هي الأساس.');
  return noteClean(parts.join(' '));
}
function showResult() {
  const D = S.resDemo || null; S.emptySession = false;
  let okN, total, sc, items, a0, a1, note;
  if (D) {
    okN = D.okN; total = D.total; sc = D.sc; a0 = D.a0; a1 = D.a1; note = D.note;
    items = D.rows.map(r => ({ a: { n: r.n }, w: { t: r.w }, m: { st: r.st || 'wrong', heard: r.h }, tag: r.tag }));
  } else {
  // only words the session actually judged count: an empty session has no numbers to invent
  const heard = S.live.heard.join(' ');
  const heardAny = S.live.heard.length > 0 || S.live.marks.some(r => r.some(Boolean));
  const marks = S.live.marks.map(r => r.map(m => m || { st: 'missing' }));
  const flat = S.live.flat; const words = heardAny ? flat.map(f => marks[f.ai][f.wi]) : [];
  okN = words.filter(w => w.st === 'ok' || w.st === 'close').length;
  total = words.length;
  sc = words.length ? Math.round(100 * okN / words.length) : 0;
  items = [];
  if (heardAny) S.ayahs.forEach((a, ai) => a.w.forEach((w, wi) => { const m = marks[ai][wi]; if (m.st === 'wrong' || m.st === 'missing') items.push({ a, w, m, tag: errTag(m, w) }); }));
  a0 = S.ayahs[0] ? S.ayahs[0].n : 1; a1 = S.ayahs.at(-1).n;
  S.emptySession = !heardAny;
  }
  const name = sname(S.curSurah);
  if (!D && !S.emptySession) {
    const rules = {}; items.forEach(e => e.w.r.forEach(c => { if (TJ[c] && TJ[c][1] !== 'silent') rules[c] = (rules[c] || 0) + 1; }));
    const h = ls.get('hist', []);
    h.unshift({ day: new Date().toDateString(), d: today(), name, s: S.curSurah, a: a0, b: a1, score: sc, words: total, rules, weak: items.slice(0, 12).map(x => x.w.t) });
    ls.set('hist', h.slice(0, 400));
  }
  const taskMsg = D || S.emptySession ? '' : completeTask(sc);
  S.revealed = true;
  const multi = S.page && S.page.surahs.length > 1;
  const rows = items.slice(0, 40).map(x => `<div class="mist">
    <span class="ano">${A2(x.a.n)}</span>
    <span class="wbox">${esc(x.w.t)}</span>
    <span class="heard"><span class="hlbl">شمع</span><b>${x.m.st === 'missing' ? 'لم تُسمَع' : esc(x.m.heard || '')}</b></span>
    <span class="tag">${x.tag}</span></div>`).join('');
  app.innerHTML = `<div class="scr res">
  ${simpleBar('النتيجة', `سورة ${name} · صفحة ${A2(S.pageNum)} · الآيات ${A2(a0)}–${A2(a1)}`)}
  <div class="card scorecard">
    <div class="bigscore">${A2(sc)}<i>٪</i></div>
    <div class="sub">${A2(okN)} كلمة صحيحة من ${A2(total)}</div>
    <div class="bar2"><i style="width:${sc}%"></i></div>
    <div class="meta">${items.length ? (items.length === 1 ? 'ملاحظة واحدة بحسب ترتيب الآيات' : A2(items.length) + ' ملاحظات بحسب ترتيب الآيات') : S.emptySession ? 'مفيش تسميع اتسجل في الجلسة دي' : 'مفيش ملاحظات، ما شاء الله'}</div>
  </div>
  ${taskMsg ? `<div class="card tight"><div class="cap" style="color:var(--gold2)">${taskMsg}</div></div>` : ''}
  ${items.length ? `<div class="hd rshd">الملاحظات</div><div class="card notescard">${rows}</div>` : ''}
  <div class="sheikh"><div class="hd">ملاحظة الشيخ</div><p>${esc(note || (S.emptySession ? 'مفيش صوت اتسجل في الجلسة دي، فمفيش تقدير. التصحيح بالصوت لسه مش متوصل، فسمّع لشيخك مباشرة.' : sheikhNote(items)))}</p></div>
  <div class="btnrow rbtns"><button class="btn ghost" id="again">أعد ${IC.redo}</button><button class="btn" id="next">التالي ${A2(S.pageNum + 1)} ${IC.chev}</button></div>
  </div>`;
  backWire();
  document.getElementById('again').onclick = () => { S.revealed = true; resetLive(); recScreen(); };
  document.getElementById('next').onclick = () => openPage(S.pageNum + 1);
  const abt = document.getElementById('abt'); if (abt) abt.onclick = () => aboutScreen(false);
}

// ---------- simple bar ----------
function simpleBar(title, sub) {
  return `<div class="bar"><button class="ibtn" id="backb" aria-label="رجوع">${IC.back}</button><div class="titles"><b>${title}</b>${sub ? `<span>${sub}</span>` : ''}</div><span style="width:38px;flex:none"></span></div>`;
}
function backWire(to) { const b = document.getElementById('backb'); if (b) b.onclick = to || (() => mushafScreen()); }

// ---------- mashayikh ----------
function mmss(s) { s = Math.max(0, Math.round(s || 0)); return A2(Math.floor(s / 60)) + ':' + A2(String(s % 60).padStart(2, '0')); }
function mashScreen() {
  if (!S.page) { openPage(S.pageNum, { force: true }); return; }
  stopAudio();
  S.msh.i = Math.min(Math.max(0, S.msh.i), S.ayahs.length - 1);
  const a = S.ayahs[S.msh.i]; const info = sInfo(a.s);
  const rec = RECITERS.find(r => r.k === S.mshRec) || RECITERS[0];
  app.innerHTML = `<div class="scr mash">
  ${simpleBar('مشايخ')}
  <div class="card ayahcard">
    <div class="ref">سورة ${sname(a.s)} · الآية ${A2(a.n)}</div>
    <div class="txt">${a.w.map(w => esc(w.t)).join(' ')}</div>
    <div class="rule"></div>
    <div class="sh">${rec.n}</div>
    <div class="shd">${rec.d.split(' · ')[0]} · الآية ${A2(a.n)} من ${A2(info.numberOfAyahs || 0)}</div>
  </div>
  <div class="card player">
    <div class="pseek" id="seek"><i id="sfill"></i><b id="sknob"></b></div>
    <div class="ptimes"><span id="tcur" dir="ltr">٠:٠٠</span><span id="tdur" dir="ltr">٠:٠٠</span></div>
    <div class="pctl">
      <button class="rnd" id="next" aria-label="الآية التالية">${IC.next}</button>
      <button class="play" id="play" aria-label="تشغيل">${IC.play}</button>
      <button class="rnd" id="prev" aria-label="الآية السابقة">${IC.prev}</button>
      <button class="rate" id="rate">١×</button>
    </div>
  </div>
  <div class="hd">القراء</div>
  <div class="card rlist">${RECITERS.map(r => `<div class="rrow ${r.k === S.mshRec ? 'sel' : ''}" data-k="${r.k}"><span class="av">${IC.people}</span><span class="nm"><b>${r.n}</b><span>${r.d}</span></span><span class="ck" style="opacity:${r.k === S.mshRec ? 1 : 0}">✓</span></div>`).join('')}</div>
  ${navHTML('mash')}
  </div>`;
  backWire(); navWire();
  document.getElementById('play').onclick = () => { if (S.player && S.player.playing) mashPause(); else mashPlay(); };
  const sk = document.getElementById('seek');
  if (sk) sk.onclick = (e) => {
    const r = sk.getBoundingClientRect(); const p = Math.min(1, Math.max(0, (r.right - e.clientX) / r.width));
    if (S.audio && S.audio.duration) { S.audio.currentTime = p * S.audio.duration; if (S.player) { S.player.t = S.audio.currentTime; S.player.d = S.audio.duration; } paintPlayer(); }
  };
  document.getElementById('prev').onclick = () => { S.msh.i = Math.max(0, S.msh.i - 1); mashScreen(); };
  document.getElementById('next').onclick = () => { S.msh.i = Math.min(S.ayahs.length - 1, S.msh.i + 1); mashScreen(); };
  document.getElementById('rate').onclick = () => { const r = [1, 1.5, 1.25, 0.75]; const cur = S.player ? S.player.rate : 1; const nx = r[(r.indexOf(cur) + 1) % r.length]; if (S.audio) S.audio.playbackRate = nx; if (S.player) S.player.rate = nx; document.getElementById('rate').textContent = A2(String(nx)) + '×'; };
  document.querySelectorAll('.rrow').forEach(r => r.onclick = () => { S.mshRec = r.dataset.k; ls.set('reciter', S.mshRec); mashScreen(); });
  paintPlayer(); preloadDur(a);
}
function preloadDur(a) {
  if (S.player && S.player.playing) return;
  const url = `https://everyayah.com/data/${S.mshRec}/${pad3(a.s)}${pad3(a.n)}.mp3`;
  const au = new Audio(url); au.preload = 'metadata';
  au.onloadedmetadata = () => { const c = document.getElementById('tdur'); if (c && !(S.player && S.player.d)) c.textContent = mmss(au.duration); };
  au.onerror = () => { const c = document.getElementById('tdur'); if (c) c.textContent = '—'; };
}
function mashPlay() {
  const a = S.ayahs[S.msh.i]; if (!a) return;
  stopAudio();
  const url = `https://everyayah.com/data/${S.mshRec}/${pad3(a.s)}${pad3(a.n)}.mp3`;
  const au = new Audio(url); S.audio = au;
  S.player = { playing: true, t: 0, d: 0, rate: 1 };
  au.playbackRate = 1;
  au.onloadedmetadata = () => { if (S.player) { S.player.d = au.duration || 0; paintPlayer(); } };
  au.ontimeupdate = () => { if (S.player) { S.player.t = au.currentTime; paintPlayer(); } };
  au.onended = () => { if (S.msh.i < S.ayahs.length - 1) { S.msh.i++; mashScreen(); mashPlay(); } else { S.player = { playing: false, t: 0, d: 0, rate: 1 }; paintPlayer(); } };
  au.onerror = () => { S.player = { playing: false, t: 0, d: 0, rate: 1 }; paintPlayer(); const c = document.getElementById('tdur'); if (c) c.textContent = 'تعذر التشغيل'; };
  au.play().catch(() => {});
  paintPlayer();
}
function mashPause() { if (S.audio) S.audio.pause(); if (S.player) S.player.playing = false; paintPlayer(); }
function paintPlayer() {
  const p = S.player || { playing: false, t: 0, d: 0, rate: 1 };
  const pl = document.getElementById('play'); if (pl) pl.innerHTML = p.playing ? IC.pause : IC.play;
  const f = document.getElementById('sfill'), k = document.getElementById('sknob');
  const pc = p.d ? Math.min(100, 100 * p.t / p.d) : 0;
  if (f) f.style.width = pc + '%';
  if (k) k.style.insetInlineStart = pc + '%';
  const tc = document.getElementById('tcur'), td = document.getElementById('tdur');
  if (tc) tc.textContent = mmss(p.t); if (td && p.d) td.textContent = mmss(p.d);
  const rt = document.getElementById('rate'); if (rt) rt.textContent = A2(String(p.rate || 1)) + '×';
}

// ---------- hifz ----------
async function hifzScreen() {
  stopAudio();
  try { await loadMeta(); } catch (e) { app.innerHTML = `<div class="scr">${simpleBar('حفظ')}<div class="card"><div class="cap">${e.message}</div></div>${navHTML('hifz')}</div>`; backWire(); navWire(); return; }
  const pl = ls.get('plan', null);
  if (!pl) {
    const opts = S.meta.surahs.map(s => `<option value="${s.number}" ${s.number == 112 ? 'selected' : ''}>${A2(s.number)}. ${s.name.replace(/^سُورَةُ\s*/, '')}</option>`).join('');
    app.innerHTML = `<div class="scr">${simpleBar('خطة الحفظ')}
    <div class="card"><div class="cap" style="text-align:right;line-height:1.9;margin-bottom:10px">اختار السورة اللي بتحفظها وكام آية في اليوم. التطبيق هيطلبلك الحفظ الجديد كل يوم، ويجدول مراجعة الآيات القديمة بعد ١ ثم ٣ ثم ٧ ثم ١٤ ثم ٣٠ يوم.</div>
    <label class="lbl">السورة</label><select id="psur">${opts}</select>
    <div class="row" style="margin-top:10px"><div><label class="lbl">أبدأ من آية</label><input type="number" id="pa" min="1" value="1"></div><div><label class="lbl">آيات في اليوم</label><input type="number" id="pp" min="1" max="20" value="3"></div></div>
    <button class="btn" id="pmk" style="margin-top:12px">ابدأ الخطة</button></div>${navHTML('hifz')}</div>`;
    backWire(); navWire();
    document.getElementById('pmk').onclick = () => {
      const sn = +document.getElementById('psur').value;
      ls.set('plan', { surah: sn, ptr: Math.max(1, +document.getElementById('pa').value || 1), per: Math.max(1, +document.getElementById('pp').value || 3), doneDay: -1, reviews: [] });
      hifzScreen();
    };
    return;
  }
  const c = sInfo(pl.surah).numberOfAyahs || 1, tasks = planTasks(pl), upcoming = pl.reviews.filter(r => r.due > today()).sort((a, b) => a.due - b.due);
  const done = Math.min(pl.ptr - 1, c);
  app.innerHTML = `<div class="scr">${simpleBar('خطة الحفظ', sname(pl.surah))}
  <div class="card"><div class="cap" style="text-align:right">التقدم: ${A2(done)} من ${A2(c)} آية</div><div class="bar2" style="height:4px;border-radius:99px;background:rgba(255,255,255,.1);margin-top:8px;overflow:hidden"><i style="display:block;height:100%;width:${Math.round(100 * done / c)}%;background:linear-gradient(90deg,var(--gold3),var(--gold2))"></i></div></div>
  <div class="card"><div class="hd">مهام النهاردة</div>${tasks.length ? tasks.map((t, i) => `<div class="srow"><span class="t">${t.type == 'new' ? 'حفظ جديد' : 'مراجعة'}<div class="s">${sname(t.s)} · آية ${A2(t.a)}–${A2(t.b)}</div></span><button class="btn sm pt" data-i="${i}" style="width:auto;padding:9px 16px">ابدأ</button></div>`).join('') : '<div class="cap">خلصت كل مهام النهاردة ما شاء الله</div>'}</div>
  ${upcoming.length ? `<div class="card"><div class="hd">مراجعات جاية</div>${upcoming.slice(0, 6).map(r => `<div class="srow"><span class="t">${sname(r.s)} ${A2(r.a)}–${A2(r.b)}</span><span class="cap">بعد ${A2(r.due - today())} يوم</span></div>`).join('')}</div>` : ''}
  <button class="btn ghost stickybtm" id="prst">خطة جديدة</button>
  ${navHTML('hifz')}</div>`;
  backWire(); navWire();
  document.querySelectorAll('.pt').forEach(b => b.onclick = async () => {
    const t = tasks[+b.dataset.i];
    await openPage(surahStartPage(t.s));
    S.task = { type: t.type, id: t.id, s: t.s, a: t.a, b: t.b };
    resetLive(); recScreen();
  });
  document.getElementById('prst').onclick = () => { if (confirm('تبدأ خطة جديدة وتمسح الحالية؟')) { ls.set('plan', null); hifzScreen(); } };
}

// ---------- settings ----------
function settingsScreen() {
  const a = S.page && S.ayahs[0];
  const rec = RECITERS.find(r => r.k === S.mshRec) || RECITERS[0];
  app.innerHTML = `<div class="scr set">${simpleBar('الإعدادات')}
  <div class="card prevcard"><div class="q" style="font-size:${PREV_FS[fsIdx()]}px">ٱللَّهُ لَا يَسْتَهْزِئُ بِهِمْ</div><div class="cap2">معاينة حجم الخط ${A2(fsIdx() + 1)}</div></div>
  <div class="card scard">
    <div class="srow"><span class="t">حجم الخط</span><span class="stepper"><button class="ibtn" id="fmin">${IC.minus}</button><span class="fsize">${A2(fsIdx() + 1)}</span><button class="ibtn" id="fplus" ${fsIdx() >= FS.length - 1 ? 'disabled' : ''}>${IC.plus}</button></span></div>
    <div class="srow"><span class="t">الوضع الليلي</span><div class="sw ${S.night ? 'on' : ''}" id="night"></div></div>
    <div class="srow"><span class="t">التجويد<div class="s">تلوين أحكام التجويد في المصحف</div></span><div class="sw ${tjOn() ? 'on' : ''}" id="tjsw"></div></div>
    <div class="srow"><span class="t">المستوى</span><span class="lvl seg">${[1, 2, 3].map(v => `<button class="lv ${LVL() === v ? 'on' : ''}" data-v="${v}">${LVLN[v]}</button>`).join('')}</span></div>
    <div class="srow pick"><span class="t">القارئ<div class="s">${rec.n}</div></span><span class="chev">‹</span><select id="rc" class="rcsel">${RECITERS.map(r => `<option value="${r.k}" ${r.k === S.mshRec ? 'selected' : ''}>${r.n}</option>`).join('')}</select></div>
  </div>
  <div class="note2">الخطأ لا يمر في أي مستوى. المستوى يحدد عدد الملاحظات فقط.</div>
  <div class="card warn2"><div class="hd">تنبيه</div><p>نتائج التصحيح من نموذج آلي، ولا تنفي عن الشيخ. <button class="linkbtn" id="abt">التنبيه الكامل</button></p></div>
  </div>`;
  backWire();
  document.getElementById('fmin').onclick = () => { setFont(-1); settingsScreen(); };
  document.getElementById('fplus').onclick = () => { setFont(1); settingsScreen(); };
  document.getElementById('night').onclick = () => { S.night = !S.night; ls.set('night', S.night); document.body.classList.toggle('night', S.night); settingsScreen(); };
  document.getElementById('tjsw').onclick = () => { ls.set('tj', !tjOn()); settingsScreen(); };
  document.querySelectorAll('.lv').forEach(b => b.onclick = () => { ls.set('lvl', +b.dataset.v); settingsScreen(); });
  document.getElementById('rc').onchange = (e) => { S.mshRec = e.target.value; ls.set('reciter', S.mshRec); settingsScreen(); };
  const wmt = document.getElementById('wmt'); if (wmt) wmt.onclick = () => { const on = !ls.get('wm', false); ls.set('wm', on); if (on) { ls.set('tj', true); ensureTajweed().catch(() => {}); } settingsScreen(); };
  const rd = document.getElementById('redl'); if (rd) rd.onclick = () => { try { window.TasmeeNative.redownload(); } catch {} };
  document.getElementById('abt').onclick = () => aboutScreen(false);
}

// ---------- about / required AI notice ----------
function aboutScreen(first) {
  app.innerHTML = `<div class="scr">${first ? '' : simpleBar('عن التطبيق')}
  <div class="card" style="border-color:var(--line2)"><div class="hd">تنبيه مهم</div>
  <div class="qml">${QML_AR}</div>
  <div dir="ltr" style="font-size:12px;line-height:1.7;color:var(--mut);margin-top:12px;text-align:left">${QML_EN}</div></div>
  <div class="card"><div class="cap" style="text-align:right;line-height:1.9">التطبيق مجاني وبدون إعلانات، وكل تحليل الصوت بيحصل على موبايلك ومفيش صوت بيتبعت لأي سيرفر.<br>النماذج: Tarteel whisper-base-ar-quran (Apache-2.0) لتتبع الكلمات، ومُعلّم القرآن quran-muaalem من obadx (QML 1.0) لكشف التجويد من الصوت. نص المصحف من api.alquran.cloud، وتلاوات الشيوخ من everyayah.com.</div></div>
  ${first ? '<button class="btn stickybtm" id="ack">فهمت، ابدأ</button>' : '<div class="stickybtm"><button class="btn ghost" id="bk">رجوع</button></div>'}
  </div>`;
  if (first) document.getElementById('ack').onclick = () => { ls.set('qml_ack', true); openPage(S.pageNum, { force: true }); };
  else document.getElementById('bk').onclick = () => settingsScreen();
}

// ---------- boot ----------
document.body.classList.toggle('night', !!S.night);
// localhost-only debug routes for visual testing
if (/^#dbg=/.test(location.hash) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  const mode = location.hash.slice(5);
  (async () => {
    await loadMeta(); const d = await loadPage(3);
    S.page = d; S.pageNum = 3; S.ayahs = d.ayahs; S.curSurah = d.surahs[0]; ls.set('page', 3);
    if (mode === 'fihris') return fihrisScreen();
    if (mode === 'mash') return mashScreen();
    if (mode === 'set') return settingsScreen();
    if (mode === 'hifz') return hifzScreen();
    if (mode === 'reclive') return openRec();
    if (mode === 'resempty') { resetLive(); return showResult(); }
    const mres = /^result(tj|0|1|3)$/.exec(mode);
    if (mode === 'rec' || mres) {
      const seed = !mres || mres[1] === '3'
        ? { 14: { st: 'wrong', heard: 'قُلُوبِهِمْ' }, 30: { st: 'missing' }, 52: { st: 'wrong', heard: 'يُؤْمِنُونَ' } }
        : mres[1] === '1' ? { 9: { st: 'wrong', heard: 'عَلِيمٌ' } }
        : mres[1] === 'tj' ? { 4: { st: 'wrong', heard: 'كُفُوًا', tj: [{ kind: 'madd', text: 'مد طبيعي (٢ حركات): المد اتنطق مختلف' }] }, 6: { st: 'missing' } }
        : {};
      resetLive(); const L = S.live; let k = 0;
      for (let ai = 0; ai < S.ayahs.length; ai++) for (let wi = 0; wi < S.ayahs[ai].w.length; wi++) {
        k++; L.marks[ai][wi] = seed[k] || { st: 'ok' };
      }
      L.heard = ['إن الذين كفروا سواء عليهم'];
      if (mres) {
        S.revealed = true;
        if (mres[1] === '3') S.resDemo = {
          a0: 6, a1: 16, sc: 97, okN: 133, total: 172,
          rows: [
            { n: 9, w: 'مَرَضٌ', h: 'مَرْضًا', tag: 'الحركة' },
            { n: 10, w: 'أَلَمْ', h: 'لَمْ تُسْمَع', st: 'missing', tag: 'كلمة ناقصة' },
            { n: 12, w: 'يَشْعُرُونَ', h: 'يَشْعُرُونَ', tag: 'حرف المدّ' },
            { n: 15, w: 'يَسْتَهْزِئُ', h: 'يَسْتَهْزِي', tag: 'الهمزة' },
          ],
          note: 'أحسنت، أعد الآية ١٥ ببطء، وانتبه لهمزة «يستهزئ» ثم لمدّ «يشعرون» في الآية ١٢.',
        };
        return showResult();
      }
      L.pos = Math.max(1, Math.round(L.flat.length * 0.82));
      if (!mres) { let q = 0; for (let ai = 0; ai < S.ayahs.length; ai++) for (let wi = 0; wi < S.ayahs[ai].w.length; wi++) { q++; if (q > L.pos) L.marks[ai][wi] = { st: 'missing' }; } }
      S.rec = { state: 'recording' }; S.t0 = Date.now(); recScreen(); paintLive(); return;
    }
    mushafScreen();
  })();
} else if (ls.get('qml_ack', false)) openPage(S.pageNum, { force: true }); else aboutScreen(true);
