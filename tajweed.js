// Tajweed-from-voice worker: wav2vec2 (distilled from quran-muaalem, QML 1.0 license) via onnxruntime-web.
import * as ort from 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort.min.mjs';
ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
ort.env.wasm.numThreads = 1;
let sess = null, REF = null, ID2TOK = null;
const MADD = new Set(['ا', 'ۦ', 'ۥ', '۪', 'ٲ']);

async function fetchCached(url, onp) {
  const cache = await caches.open('tasmee-models-v1'); let r = await cache.match(url);
  if (!r) {
    const net = await fetch(url); if (!net.ok) throw new Error('تعذر تحميل ' + url);
    const total = +net.headers.get('content-length') || 0; const rd = net.body.getReader(); const chunks = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); got += value.length; onp && onp(got, total); }
    const blob = new Blob(chunks); await cache.put(url, new Response(blob)); return blob.arrayBuffer();
  }
  onp && onp(1, 1); return r.arrayBuffer();
}
async function init(m) {
  const parts = m.parts; const bufs = [];
  for (let i = 0; i < parts.length; i++) bufs.push(new Uint8Array(await fetchCached(parts[i], (g, t) => self.postMessage({ type: 'progress', pct: Math.min(99, Math.round(100 * (i + (t ? g / t : 0.5)) / parts.length)) }))));
  const total = bufs.reduce((a, b) => a + b.length, 0); let all = new Uint8Array(total); let o = 0; for (let i = 0; i < bufs.length; i++) { all.set(bufs[i], o); o += bufs[i].length; bufs[i] = null; }
  bufs.length = 0;
  // low-memory first (phones): no extra optimised graph copy, no arena; fall back to the old settings only if that fails
  const tries = [{ executionProviders: ['wasm'], graphOptimizationLevel: 'disabled', enableCpuMemArena: false, enableMemPattern: false }, { executionProviders: ['wasm'], graphOptimizationLevel: 'basic', enableCpuMemArena: false, enableMemPattern: false }];
  let lastErr = null;
  for (const opt of tries) { try { sess = await ort.InferenceSession.create(all, opt); lastErr = null; break; } catch (e) { lastErr = e; sess = null; } }
  all = null;
  if (lastErr) { const x = lastErr; throw new Error('ORT:' + (typeof x === 'number' ? x : (x && x.message) || x)); }
  const rb = await fetchCached(m.ref); REF = JSON.parse(new TextDecoder().decode(await new Response(new Blob([rb]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()));
  const vocab = await (await fetch(m.vocab)).json(); ID2TOK = {}; for (const [k, v] of Object.entries(vocab.phonemes)) ID2TOK[v] = k;
  self.postMessage({ type: 'ready' });
}
function wordIndexMap(v) {
  if (v._wm) return v._wm; const toks = []; const re = /\S+/g; let mm; let wi = 0;
  const strip = (s) => s.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200C\u200D\u08D3-\u08FF]/g, '').replace(/[^\u0621-\u064A]/g, '');
  while ((mm = re.exec(v.u))) { const isW = strip(mm[0]).length > 0; toks.push({ s: mm.index, e: mm.index + mm[0].length, w: isW ? wi++ : -1 }); }
  const charW = (c) => { let last = -1; for (const t of toks) { if (c >= t.s && c < t.e) return t.w; if (t.s <= c && t.w >= 0) last = t.w; } return last; };
  const pw = v.pi.map((_, i) => charW(v.pm[String(i)] ?? 0)); v._wm = { pw, nWords: wi }; return v._wm;
}
function greedy(L) {
  const [, T, C] = L.dims; const ids = []; let prev = -1;
  for (let i = 0; i < T; i++) { let bi = 0, bv = -1e9; for (let c = 0; c < C; c++) { const v = L.data[i * C + c]; if (v > bv) { bv = v; bi = c; } } if (bi !== prev && bi !== 0) ids.push(bi); prev = bi; }
  return ids;
}
// align hyp to expected, free leading/trailing hyp extras. returns status per expected phoneme: 0 match, 1 sub (with heard id), 2 deleted
function alignPh(E, H) {
  const m = E.length, n = H.length; const D = Array.from({ length: m + 1 }, () => new Float32Array(n + 1)); const B = Array.from({ length: m + 1 }, () => new Uint8Array(n + 1));
  for (let i = 1; i <= m; i++) { D[i][0] = i; B[i][0] = 1; }
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    const c = [D[i - 1][j - 1] + (E[i - 1] === H[j - 1] ? 0 : 1), D[i - 1][j] + 1, D[i][j - 1] + 1]; let k = 0; if (c[1] < c[k]) k = 1; if (c[2] < c[k]) k = 2; D[i][j] = c[k]; B[i][j] = k;
  }
  let j = 0; for (let t = 0; t <= n; t++) if (D[m][t] < D[m][j]) j = t; const dist = D[m][j];
  const st = new Array(m); let i = m;
  while (i > 0) { if (j === 0) { st[i - 1] = { s: 2 }; i--; continue; } const k = B[i][j]; if (k === 0) { st[i - 1] = E[i - 1] === H[j - 1] ? { s: 0 } : { s: 1, h: H[j - 1] }; i--; j--; } else if (k === 1) { st[i - 1] = { s: 2 }; i--; } else j--; }
  return { st, dist };
}
async function run(m) {
  const x0 = m.pcm; let mean = 0; for (const v of x0) mean += v; mean /= x0.length; let va = 0; for (const v of x0) va += (v - mean) ** 2; va /= x0.length; const sd = Math.sqrt(va + 1e-7);
  const x = new Float32Array(x0.length); for (let i = 0; i < x.length; i++) x[i] = (x0[i] - mean) / sd;
  const out = await sess.run({ audio: new ort.Tensor('float32', x, [1, x.length]), attention_mask: new ort.Tensor('int64', new BigInt64Array(x.length).fill(1n), [1, x.length]) });
  const H = greedy(out.logits_0_phonemes);
  // expected sequence for the words
  const E = [], meta = [];
  for (const w of m.words) { const v = REF[w.k]; if (!v) continue; const wm = wordIndexMap(v); if (wm.nWords !== w.n) continue; v.pi.forEach((id, i) => { if (wm.pw[i] === w.w) { E.push(id); meta.push({ wid: w.id, k: w.k, i, v }); } }); }
  if (!E.length) return { notes: {}, per: null };
  const { st, dist } = alignPh(E, H); const per = dist / E.length;
  const notes = {};
  if (per <= (m.lvl === 3 ? 0.7 : 0.55)) st.forEach((s, q) => {
    if (s.s === 0) return; const mt = meta[q]; const tok = ID2TOK[E[q]] || '?'; const rules = (mt.v.tr[mt.i] || []);
    const arr = notes[mt.wid] || (notes[mt.wid] = []); let n;
    const madd = rules.find(r => /Madd/i.test(r.t));
    if (madd && (s.s === 2 || MADD.has(tok))) n = { kind: 'madd', text: `${madd.ar}: ${s.s === 2 ? 'المد اتقصّر أو ناقص' : 'المد اتنطق مختلف'}` };
    else if (rules.length) n = { kind: 'rule', text: `${rules[0].ar}: النطق مش مطابق للمتوقع` };
    else if (/[\u064B-\u0652\u0670]|[َُِ۪]/.test(tok) && tok.length === 1 && !/[ء-ي]/.test(tok)) n = { kind: 'harakah', text: s.s === 2 ? 'حركة ناقصة' : 'حركة مختلفة' };
    else n = { kind: 'letter', text: s.s === 2 ? `حرف «${tok}» ناقص` : `حرف «${tok}» اتنطق «${ID2TOK[s.h] || '؟'}»` };
    if (!arr.some(a => a.text === n.text)) arr.push(n);
  });
  return { notes, per: +per.toFixed(2), skipped: per > 0.55, dbg: [E.length, H.length, x0.length, E.slice(0,8), H.slice(0,8)] };
}

// ---- word-level streaming: expected phonemes of the next words vs a short sliding window ----
function greedyF(L) {
  const [, T, C] = L.dims; const ids = [], fr = []; let prev = -1;
  for (let i = 0; i < T; i++) { let bi = 0, bv = -1e9; for (let c = 0; c < C; c++) { const v = L.data[i * C + c]; if (v > bv) { bv = v; bi = c; } } if (bi !== prev && bi !== 0) { ids.push(bi); fr.push(i); } prev = bi; }
  return { ids, fr, T };
}
function alignStream(E, H) {
  const m = E.length, n = H.length; const D = Array.from({ length: m + 1 }, () => new Float32Array(n + 1)); const B = Array.from({ length: m + 1 }, () => new Uint8Array(n + 1));
  for (let j = 1; j <= n; j++) { D[0][j] = j * 0.7; B[0][j] = 2; }
  for (let i = 1; i <= m; i++) { D[i][0] = i * 0.6; B[i][0] = 1; }
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    const c = [D[i - 1][j - 1] + (E[i - 1] === H[j - 1] ? 0 : 1), D[i - 1][j] + 1, D[i][j - 1] + 1]; let k = 0; if (c[1] < c[k]) k = 1; if (c[2] < c[k]) k = 2; D[i][j] = c[k]; B[i][j] = k;
  }
  let bi = 0; for (let i = 0; i <= m; i++) if (D[i][n] <= D[bi][n]) bi = i;
  const st = new Array(bi), hj = new Array(bi).fill(-1); let i = bi, j = n;
  while (i > 0) { if (j === 0) { st[i - 1] = { s: 2 }; i--; continue; } const k = B[i][j]; if (k === 0) { st[i - 1] = E[i - 1] === H[j - 1] ? { s: 0 } : { s: 1, h: H[j - 1] }; hj[i - 1] = j - 1; i--; j--; } else if (k === 1) { st[i - 1] = { s: 2 }; i--; } else j--; }
  return { st, hj, end: bi };
}
function mkNote(s, tok, mt) {
  const rules = (mt.v.tr[mt.i] || []); let n; const madd = rules.find(r => /Madd/i.test(r.t));
  if (madd && (s.s === 2 || MADD.has(tok))) n = { kind: 'madd', text: `${madd.ar}: ${s.s === 2 ? 'المد اتقصّر أو ناقص' : 'المد اتنطق مختلف'}` };
  else if (rules.length) n = { kind: 'rule', text: `${rules[0].ar}: النطق مش مطابق للمتوقع` };
  else if (/[\u064B-\u0652\u0670]|[َُِ۪]/.test(tok) && tok.length === 1 && !/[ء-ي]/.test(tok)) n = { kind: 'harakah', text: s.s === 2 ? 'حركة ناقصة' : 'حركة مختلفة' };
  else n = { kind: 'letter', text: s.s === 2 ? `حرف «${tok}» ناقص` : `حرف «${tok}» اتنطق «${ID2TOK[s.h] || '؟'}»` };
  return n;
}
async function stream(m) {
  const x0 = m.pcm; let mean = 0; for (const v of x0) mean += v; mean /= x0.length; let va = 0; for (const v of x0) va += (v - mean) ** 2; va /= x0.length; const sd = Math.sqrt(va + 1e-7);
  const x = new Float32Array(x0.length); for (let i = 0; i < x.length; i++) x[i] = (x0[i] - mean) / sd;
  const out = await sess.run({ audio: new ort.Tensor('float32', x, [1, x.length]), attention_mask: new ort.Tensor('int64', new BigInt64Array(x.length).fill(1n), [1, x.length]) });
  const { ids: H, fr, T } = greedyF(out.logits_0_phonemes);
  const E = [], meta = [], wordsOf = [];
  for (const w of m.words) { const v = REF[w.k]; if (!v) break; const wm = wordIndexMap(v); if (wm.nWords !== w.n) break; const a = E.length; v.pi.forEach((id, i) => { if (wm.pw[i] === w.w) { E.push(id); meta.push({ wid: w.id, k: w.k, i, v }); } }); if (E.length === a) break; wordsOf.push({ id: w.id, a, b: E.length }); }
  if (!E.length || !H.length) return { res: [], committed: 0, cutFrame: 0, T };
  const { st, hj, end } = alignStream(E, H);
  const res = []; let lastEndFrame = 0;
  for (const w of wordsOf) {
    if (w.b > end) break; let bad = 0, lastj = -1; for (let q = w.a; q < w.b; q++) { if (st[q].s !== 0) bad++; if (hj[q] >= 0) lastj = hj[q]; }
    const len = w.b - w.a; res.push({ id: w.id, err: bad / len, last: st[w.b - 1].s === 0, endFrame: lastj >= 0 ? fr[lastj] : -1, a: w.a, b: w.b });
  }
  // commit rule: hold back the last word unless it is perfect, or the speaker paused / finished
  const c = m.ctx || 0; let n = 0;
  if (m.final) n = Math.max(0, res.length - c); else for (let k = c; k < res.length; k++) { const nx = wordsOf[k + 1]; if (!nx) break; let mt = 0; for (let q = nx.a; q < Math.min(nx.b, end); q++) if (st[q].s === 0) mt++; if (mt >= 2) n = k + 1 - c; else break; }
  let cutFrame = 0; const ci = c + n - 2; if (n && ci >= 0 && res[ci].endFrame >= 0) cutFrame = res[ci].endFrame + 2;
  const notes = {};
  for (let k = c; k < c + n; k++) { const r = res[k]; if (r.err > 0 && r.err <= (m.lvl === 3 ? 0.7 : 0.5)) for (let q = r.a; q < r.b; q++) { if (st[q].s === 0) continue; const nn = mkNote(st[q], ID2TOK[E[q]] || '?', meta[q]); const arr = notes[r.id] || (notes[r.id] = []); if (!arr.some(a => a.text === nn.text)) arr.push(nn); } }
  return { dbg: [E.length, H.length, end, H.map(h => ID2TOK[h] || '?').join(''), E.slice(0, 24).map(h => ID2TOK[h] || '?').join(''), res.map(r => r.err.toFixed(2) + '/' + r.endFrame).join(' ')], res: res.slice(c, c + n).map(r => ({ id: r.id, err: +r.err.toFixed(2) })), committed: n, cutFrame, T, notes, nh: H.length };
}

// ---- re-sync: search every word of the range for where the speaker actually is ----
const WPH = new Map();
function wordPh(w) {
  const key = w.k + '/' + w.w; if (WPH.has(key)) return WPH.get(key);
  let out = []; const v = REF[w.k];
  if (v) { const wm = wordIndexMap(v); if (wm.nWords === w.n) v.pi.forEach((id, i) => { if (wm.pw[i] === w.w) out.push(id); }); }
  WPH.set(key, out); return out;
}
function candCost(E, H) {
  const m = E.length, n = H.length; let prev = new Float32Array(n + 1); for (let j = 0; j <= n; j++) prev[j] = j * 0.4; let cur = new Float32Array(n + 1);
  let best = prev[n];
  for (let i = 1; i <= m; i++) { cur[0] = 0; const e = E[i - 1]; for (let j = 1; j <= n; j++) { let c = prev[j - 1] + (e === H[j - 1] ? 0 : 1); const d = prev[j] + 1; if (d < c) c = d; const t = cur[j - 1] + 1; if (t < c) c = t; cur[j] = c; } if (cur[n] < best) best = cur[n]; const tmp = prev; prev = cur; cur = tmp; }
  return best / n;
}
async function resync(m) {
  const x0 = m.pcm; let mean = 0; for (const v of x0) mean += v; mean /= x0.length; let va = 0; for (const v of x0) va += (v - mean) ** 2; va /= x0.length; const sd = Math.sqrt(va + 1e-7);
  const x = new Float32Array(x0.length); for (let i = 0; i < x.length; i++) x[i] = (x0[i] - mean) / sd;
  const out = await sess.run({ audio: new ort.Tensor('float32', x, [1, x.length]), attention_mask: new ort.Tensor('int64', new BigInt64Array(x.length).fill(1n), [1, x.length]) });
  const { ids: H } = greedyF(out.logits_0_phonemes); const n = H.length; if (n < 6) return { n, best: -1 };
  const W = m.words; const ph = W.map(wordPh); const need = Math.max(24, Math.round(n * 1.8));
  // Smith-Waterman: where in the whole range does the heard phoneme string fit best (free start and end)?
  const E = [], wOf = []; for (let k = 0; k < W.length; k++) for (const p of ph[k]) { E.push(p); wOf.push(k); }
  const M = E.length; if (!M) return { n, best: -1 };
  const lo = Math.max(0, m.cur - 2), hi = m.cur + 3;
  let Hp = new Float32Array(M + 1), Hc = new Float32Array(M + 1), Sp = new Int32Array(M + 1), Sc = new Int32Array(M + 1);
  let best = 0, bj = 0, bstart = 0, loc = 0;
  for (let i = 1; i <= n; i++) {
    Hc[0] = 0; Sc[0] = 0; const h = H[i - 1];
    for (let j = 1; j <= M; j++) {
      let v = Hp[j - 1] + (E[j - 1] === h ? 2 : -1.5), st = Hp[j - 1] > 0 ? Sp[j - 1] : j - 1;
      if (Hp[j] - 1.5 > v) { v = Hp[j] - 1.5; st = Sp[j]; }
      if (Hc[j - 1] - 1.5 > v) { v = Hc[j - 1] - 1.5; st = Sc[j - 1]; }
      if (v <= 0) { v = 0; st = j; }
      Hc[j] = v; Sc[j] = st;
      if (v > best) { best = v; bj = j; bstart = st; }
      const sw = wOf[Math.min(st, M - 1)]; if (v > loc && sw >= lo && sw <= hi) loc = v;
    }
    let t = Hp; Hp = Hc; Hc = t; t = Sp; Sp = Sc; Sc = t;
  }
  return { n, best: wOf[Math.min(bstart, M - 1)], endWord: wOf[Math.min(bj - 1, M - 1)], score: +best.toFixed(1), localScore: +loc.toFixed(1) };
}
self.onmessage = async (e) => {
  const m = e.data;
  try { if (m.type === 'init') await init(m); else if (m.type === 'resync') { const r = await resync(m); self.postMessage({ type: 'result', id: m.id, ...r }); } else if (m.type === 'stream') { const r = await stream(m); self.postMessage({ type: 'result', id: m.id, ...r }); } else if (m.type === 'run') { const r = await run(m); self.postMessage({ type: 'result', id: m.id, ...r }); } }
  catch (err) { self.postMessage({ type: 'error', id: m.id, message: String(typeof err === 'number' ? 'ORT:' + err : (err && err.message) || err) }); }
};
