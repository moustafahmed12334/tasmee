// Core logic: Arabic normalization, word alignment, scoring, tajweed markup. Shared by browser + node tests.
export const norm = (s) => (s || '')
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200C\u200D\u08D3-\u08FF]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .replace(/[^\u0621-\u064A ]/g, '').replace(/\s+/g, ' ').trim();

export function lev(a, b) {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
const dist = (a, b) => lev(a, b) / Math.max(a.length, b.length, 1);

// Align heard words to expected words. Extra heard words before/after the expected text are free
// (isti'adha, basmala, silence artefacts). Returns per expected word: {st:'ok'|'close'|'wrong'|'missing', heard}
export function align(expected, heardWords) {
  const E = expected.map(norm), H = heardWords.map(norm).filter(Boolean);
  const m = E.length, n = H.length;
  const D = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  const B = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 1; i <= m; i++) { D[i][0] = i; B[i][0] = 2; }
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    const d = dist(E[i - 1], H[j - 1]);
    const sub = d <= 0.2 ? d : (d <= 0.45 ? 0.5 + d : 1.4);
    const c = [D[i - 1][j - 1] + sub, D[i - 1][j] + 1, D[i][j - 1] + 0.9];
    let k = 0; for (let t = 1; t < 3; t++) if (c[t] < c[k]) k = t;
    D[i][j] = c[k]; B[i][j] = k;
  }
  let j = 0; for (let t = 0; t <= n; t++) if (D[m][t] < D[m][j]) j = t; // trailing heard words free
  let i = m; const out = new Array(m); let extras = 0;
  while (i > 0) {
    if (j === 0) { out[i - 1] = { st: 'missing' }; i--; continue; }
    const k = B[i][j];
    if (k === 0) { const d = dist(E[i - 1], H[j - 1]); out[i - 1] = { st: d === 0 ? 'ok' : d <= 0.2 ? 'close' : 'wrong', heard: H[j - 1] }; i--; j--; }
    else if (k === 1) { out[i - 1] = { st: 'missing' }; i--; }
    else { extras++; j--; }
  }
  return { words: out, extras };
}

export function score(words) {
  const ok = words.filter(w => w.st === 'ok' || w.st === 'close').length;
  return words.length ? Math.round(100 * ok / words.length) : 0;
}

export const TJ = {
  h: ['همزة وصل', 'silent'], s: ['سكتة', 'silent'], l: ['لام شمسية', 'silent'],
  n: ['مد طبيعي (٢ حركات)', 'madd'], p: ['مد جائز (٢ أو ٤ أو ٦)', 'madd'], m: ['مد لازم/واجب (٤ إلى ٦)', 'madd'], o: ['مد لازم (٦ حركات)', 'madd'],
  q: ['قلقلة', 'qalq'], g: ['غنة (٢ حركات)', 'ghunna'], f: ['إخفاء', 'ikhfa'], c: ['إخفاء شفوي', 'ikhfa'], w: ['إدغام شفوي', 'idgham'],
  i: ['إقلاب', 'iqlab'], a: ['إدغام بغنة', 'idgham'], u: ['إدغام بغير غنة', 'idgham'], d: ['إدغام متجانسين', 'idgham'], b: ['إدغام متقاربين', 'idgham'],
};
// Parse alquran.cloud "quran-tajweed" markup into [{html, rules:[codes]}] per word
export function tajweedWords(text) {
  return text.split(/\s+/).filter(Boolean).map(tok => {
    const rules = [], segs = [];
    let plain = '', last = 0, m;
    const re = /\[([a-z])(?::\d+)?\[([^\]]*)\]/g;
    while ((m = re.exec(tok))) {
      plain += tok.slice(last, m.index);
      const st = plain.length; plain += m[2];
      rules.push(m[1]); segs.push([st, plain.length, (TJ[m[1]] || [, 'x'])[1]]);
      last = m.index + m[0].length;
    }
    plain += tok.slice(last);
    return { html: '', plain, rules, segs };
  }).filter(w => norm(w.plain));
}
export const BISM = 'بسم الله الرحمن الرحيم';
export function stripBism(words, surah, ayah) {
  if (ayah === 1 && surah !== 1 && surah !== 9 && words.length >= 4 && norm(words.slice(0, 4).map(w => w.plain ?? w).join(' ')) === BISM) return words.slice(4);
  return words;
}

// Live alignment: heard words from one spoken phrase vs the next expected words. Expected words
// after the phrase are not penalised (not recited yet). Returns per-word marks for the consumed prefix.
export function alignLive(expected, heardWords) {
  const E = expected.map(norm), H = heardWords.map(norm).filter(Boolean);
  const m = E.length, n = H.length; if (!n || !m) return { marks: [], consumed: 0 };
  const D = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  const B = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 1; i <= m; i++) { D[i][0] = i; B[i][0] = 1; }
  for (let j = 1; j <= n; j++) { D[0][j] = j * 0.9; B[0][j] = 2; }
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    const d = dist(E[i - 1], H[j - 1]);
    const sub = d <= 0.2 ? d : (d <= 0.45 ? 0.5 + d : 1.4);
    const c = [D[i - 1][j - 1] + sub, D[i - 1][j] + 1, D[i][j - 1] + 0.9];
    let k = 0; for (let t = 1; t < 3; t++) if (c[t] < c[k]) k = t;
    D[i][j] = c[k]; B[i][j] = k;
  }
  let bi = 0; for (let i = 0; i <= m; i++) if (D[i][n] <= D[bi][n] + 1e-9) bi = i; // prefer longer consumption on ties
  let i = bi, j = n; const marks = new Array(bi);
  while (i > 0) {
    if (j === 0) { marks[i - 1] = { st: 'missing' }; i--; continue; }
    const k = B[i][j];
    if (k === 0) { const d = dist(E[i - 1], H[j - 1]); marks[i - 1] = { st: d === 0 ? 'ok' : d <= 0.2 ? 'close' : 'wrong', heard: H[j - 1] }; i--; j--; }
    else if (k === 1) { marks[i - 1] = { st: 'missing' }; i--; }
    else j--;
  }
  // a trailing run of 'missing' at the end of the consumed prefix is most likely not yet said
  let c = marks.length; while (c > 0 && marks[c - 1].st === 'missing') c--;
  return { marks: marks.slice(0, c), consumed: c };
}

// Parse a whole ayah of quran-tajweed markup into words with per-word tajweed colouring.
// Tags can span word boundaries, so the text is scanned character by character.
export function tjAyah(text) {
  const chars = []; const stack = []; let i = 0;
  const open = /^\[([a-z])(?::\d+)?\[/;
  while (i < text.length) {
    const c = text[i];
    if (c === '[') { const m = open.exec(text.slice(i, i + 12)); if (m) { stack.push(m[1]); i += m[0].length; continue; } }
    else if (c === ']') { if (stack.length) stack.pop(); i++; continue; }
    chars.push({ ch: c, r: stack.length ? stack[stack.length - 1] : '' });
    i++;
  }
  const groups = []; let cur = [];
  for (const x of chars) { if (/\s/.test(x.ch)) { if (cur.length) { groups.push(cur); cur = []; } } else cur.push(x); }
  if (cur.length) groups.push(cur);
  return groups.map(cs => {
    const plain = cs.map(x => x.ch).join('');
    const rules = [...new Set(cs.map(x => x.r).filter(Boolean))];
    // A colour span is its own text run: if the colour changes where two letters join, the join
    // breaks and the word reads as separate clusters. A colour may only change where the letter
    // before it does not join forward, and never before a haraka (a mark needs its base letter).
    const NOJOIN = new Set(['ا', 'أ', 'إ', 'آ', 'ٱ', 'د', 'ذ', 'ر', 'ز', 'و', 'ؤ', 'ة', 'ى', 'ء']);
    const ARAB = /[\u0620-\u064A\u066E-\u06D3\u06FA-\u06FF]/;
    const MARK = /[\u064B-\u0652\u0670\u06D6-\u06ED]/;
    const segs = []; let j = 0;
    while (j < cs.length) {
      const k = cs[j].r; let k2 = j + 1;
      while (k2 < cs.length && cs[k2].r === k) k2++;
      segs.push({ k, t: cs.slice(j, k2).map(x => x.ch).join('') });
      j = k2;
    }
    const merged = [];
    for (const sg of segs) {
      if (merged.length) {
        const prev = merged[merged.length - 1];
        const pc = [...prev.t], sc = [...sg.t];
        let li = pc.length - 1; while (li >= 0 && MARK.test(pc[li])) li--;
        let fi = 0; while (fi < sc.length && MARK.test(sc[fi])) fi++;
        const lastCh = li >= 0 ? pc[li] : '';
        const firstCh = fi < sc.length ? sc[fi] : '';
        if ((ARAB.test(lastCh) && !NOJOIN.has(lastCh) && ARAB.test(firstCh)) || MARK.test(sc[0] || '')) { prev.t += sg.t; continue; }
      }
      merged.push({ k: sg.k, t: sg.t });
    }
    let html = '';
    for (const sg of merged) html += sg.k ? `<span class="tj tj-${(TJ[sg.k] || [, 'x'])[1]}">${sg.t}</span>` : sg.t;
    return { plain, html, rules };
  }).filter(w => norm(w.plain));
}

// quran.com tajweed markup: <rule class=xyz>…</rule>, possibly nested. Char-by-char parse,
// innermost class colours, all classes collected as rule codes (TJ keys).
export const TJC = {
  ghunnah: 'g', ham_wasl: 'h', slnt: 's', laam_shamsiyah: 'l', custom: 's',
  idgham_ghunnah: 'a', idgham_wo_ghunnah: 'u', idgham_shafawi: 'w',
  ikhafa: 'f', ikhafa_shafawi: 'c', iqlab: 'i',
  madda_normal: 'n', madda_permissible: 'p', madda_necessary: 'm',
  madda_obligatory_monfasel: 'o', madda_obligatory_mottasel: 'o', madda_lazim: 'o',
  qalaqah: 'q',
  idgham_mutajanisayn: 'd', idgham_mutaqaribayn: 'b',
  'custom-alef-maksora': 's',
};
export function tjcWord(text) {
  const chars = []; const stack = []; let i = 0;
  while (i < text.length) {
    if (text.startsWith('</rule>', i)) { if (stack.length) stack.pop(); i += 7; continue; }
    if (text[i] === '<') {
      const m = /^<rule\s+class=([^>]+)>/.exec(text.slice(i, i + 64));
      if (m) { stack.push(m[1].trim()); i += m[0].length; continue; }
      // any other markup: skip the whole tag so no latin tag text can reach the page
      const gt = text.indexOf('>', i);
      i = gt > i ? gt + 1 : i + 1;
      continue;
    }
    if (text[i] === '>') { i++; continue; }
    chars.push({ ch: text[i], r: stack.length ? stack[stack.length - 1] : '' });
    i++;
  }
  const plain = chars.map(x => x.ch).join('');
  const rules = [...new Set(chars.map(x => TJC[x.r]).filter(Boolean))];
  let html = '', j = 0; const segs = [];
  while (j < chars.length) {
    const k = chars[j].r; let k2 = j + 1;
    while (k2 < chars.length && chars[k2].r === k) k2++;
    const seg = chars.slice(j, k2).map(x => x.ch).join('');
    if (k && TJC[k]) { const cl = (TJ[TJC[k]] || [, 'x'])[1]; html += `<span class="tj tj-${cl}">${seg}</span>`; segs.push([j, k2, cl]); }
    else html += seg;
    j = k2;
  }
  return { plain, html, rules, segs };
}
