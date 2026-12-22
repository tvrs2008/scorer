// Syllables and rhymes, worked out on the phone. words.txt is built from the CMU Pronouncing
// Dictionary, ordered by how common each word is. "-" marks an unstressed vowel.
const VOWEL = /[0-9!@#$%]/;
const words = new Map();
let common = [];

export function load(text) {
  let listing = true;
  words.clear(); common = [];
  for (const row of text.split('\n')) {
    if (row === '#') { listing = false; continue; }
    const [w, ...p] = row.split(' ');
    if (!w) continue;
    words.set(w, p);
    if (listing) common.push([w, p]);
  }
}
export const ready = () => words.size > 0;

export const tokens = s => (s.normalize('NFC').replace(/[\u2018\u2019]/g, "'").match(/[\p{L}\p{M}\d]+(?:'[\p{L}\p{M}]+)*'?/gu) || []);

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = '  twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
function spell(n) {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[n / 10 | 0] + (n % 10 ? ' ' + ONES[n % 10] : '');
  if (n < 1000) return ONES[n / 100 | 0] + ' hundred' + (n % 100 ? ' ' + spell(n % 100) : '');
  return spell(n / 1000 | 0) + ' thousand' + (n % 1000 ? ' ' + spell(n % 1000) : '');
}

function prons(raw) {
  let w = raw.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  if (words.has(w)) return words.get(w);
  if (/in'$/.test(w)) { // runnin'
    const g = words.get(w.slice(0, -1) + 'g');
    if (g) return g.map(p => p.replace(/G$/, 'n'));
  }
  w = w.replace(/'$/, '');
  if (words.has(w)) return words.get(w);
  if (/'s$/.test(w)) {
    const b = words.get(w.slice(0, -2));
    if (b) return b.map(p => p + (/[szSZCj]$/.test(p) ? '-9z' : /[ptkfT]$/.test(p) ? 's' : 'z'));
  }
  return null;
}

const count = p => (p.match(/[0-9!@#$%]/g) || []).length;

function guess(w) {
  w = w.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
  if (!w) return 1;
  let n = (w.match(/[aeiouy]+/g) || []).length;
  if (/[^aeiouy]e$/.test(w) && !/[^aeiouy]le$/.test(w)) n--;
  if (/[^aeiouytd]ed$/.test(w)) n--;
  if (/[^aeiouyszxc]es$/.test(w) && !/(sh|ch|[^aeiouy]l)es$/.test(w)) n--;
  if (/(ia|io|eo|ua)(?!u)/.test(w) && !/(tion|sion|cia|tia|gion|qua|gua)/.test(w)) n++;
  return Math.max(1, n);
}

export function syllables(word) {
  if (/^\d+$/.test(word)) {
    const n = +word;
    return n < 1e6 ? spell(n).split(' ').reduce((a, w) => a + syllables(w), 0) : word.length;
  }
  const p = prons(word);
  return p ? count(p[0]) : guess(word);
}
export const lineSyllables = s => tokens(s).reduce((a, w) => a + syllables(w), 0);

// Everything from the last stressed vowel to the end of the word.
function tail(p) {
  let at = -1, any = -1;
  for (let i = 0; i < p.length; i++) if (VOWEL.test(p[i])) { any = i; if (p[i - 1] !== '-') at = i; }
  // "here" and "clear" are listed with two different vowels that most people say alike.
  return p.slice(at < 0 ? any : at).replace(/!r/g, '9r');
}
// The final syllable alone, for words like "poetry" that have no full rhyme.
const last = p => (p.match(/[a-zA-Z]?-?[0-9!@#$%][a-zA-Z]*$/) || [''])[0].replace('-', '');
function resolve(word) {
  const p = prons(word);
  if (p) return { p, guessed: false };
  const w = word.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
  for (let n = Math.min(w.length - 1, 6); n >= 2; n--) {
    const hit = common.find(([c]) => c.length > n && c.endsWith(w.slice(-n)));
    if (hit) return { p: [hit[1][0]], guessed: true };
  }
  return null;
}
function rhymeKeys(word) {
  const r = resolve(word);
  return r ? r.p.map(tail) : [word.toLowerCase()];
}

const FAMILY = {};
['pbtdkg', 'fvTDszSZCj', 'mnG', 'lr', 'wyh'].forEach((g, i) => { for (const c of g) FAMILY[c] = i; });
const shape = t => [...t].map(c => c in FAMILY ? FAMILY[c] : 'v' + c).join('');
const vowels = t => t.replace(/[^0-9!@#$%-]/g, '');

export function rhymes(word) {
  const r = resolve(word);
  if (!r) return null;
  const own = new Set(r.p), T = r.p.map(tail);
  const ends = r.p.filter(p => count(tail(p)) > 1).map(last);
  const S = T.map(shape), Vs = T.map(vowels);
  const me = word.toLowerCase().replace(/\u2019/g, "'");
  const out = { perfect: [], near: [], vowel: [], guessed: r.guessed };
  for (const [w, ps] of common) {
    if (w === me || w.endsWith("'s")) continue;
    let best = 3;
    for (const p of ps) {
      if (own.has(p) && !r.guessed) { best = 3; break; }
      const t = tail(p);
      if (T.includes(t)) best = 0;
      else if (best > 1 && (S.includes(shape(t)) || ends.includes(last(p)))) best = 1;
      else if (best > 2 && Vs.includes(vowels(t))) best = 2;
    }
    const list = [out.perfect, out.near, out.vowel][best];
    if (list && list.length < 240) list.push({ w, n: count(ps[0]) });
  }
  return out;
}

const letter = i => (i >= 26 ? letter((i / 26 | 0) - 1) : '') + String.fromCharCode(65 + i % 26);
export function scheme(lines) {
  const keys = new Map(); let used = 0;
  return lines.map(line => {
    const t = tokens(line);
    if (!t.length) return '';
    const ks = rhymeKeys(t[t.length - 1]);
    const l = keys.get(ks.find(k => keys.has(k))) || letter(used++);
    ks.forEach(k => keys.has(k) || keys.set(k, l));
    return l;
  });
}
