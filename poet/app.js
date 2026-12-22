import * as snd from './sound.js';
import * as db from './store.js';
import { FORMS } from './forms.js';
import { promptFor } from './prompts.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const view = $('#view'), sheet = $('#sheet'), tabs = $('#tabs'), recbar = $('#recbar');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const form = id => FORMS.find(f => f.id === id);
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const day = t => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const clock = s => `${s / 60 | 0}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const newest = (a, b) => (b.edited || 0) - (a.edited || 0);

const I = {
  poems: '<path d="M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5"/>',
  lines: '<path d="M4 7h11M4 12h16M4 17h7"/>',
  today: '<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/><circle cx="12" cy="12" r="3.5"/>',
  forms: '<path d="M4 5h16M4 10h16M4 15h9M4 20h9M17 14v7M14 17.5h6"/>',
  calls: '<path d="M4 6h16v13H4zM4 7l8 6 8-6"/>',
  back: '<path d="M15 4l-8 8 8 8"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  find: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>',
};
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;

/* ---------- small pieces ---------- */
let toastT;
function toast(msg, act, fn) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${act ? `<button>${esc(act)}</button>` : ''}`;
  if (act) $('button', t).onclick = () => { t.classList.remove('on'); fn(); };
  t.classList.add('on');
  if (t.showPopover) { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); } // stay above open sheets
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), act ? 7000 : 3200);
}
const oops = e => { console.error(e); toast('That didn’t save. Your phone may be out of space.'); };

function openSheet(title, body, wire) {
  sheet.innerHTML = `<div class="sh"><header><h2>${esc(title)}</h2><button class="icon" data-close aria-label="Close">${icon('close')}</button></header><div class="body">${body}</div></div>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  if (!sheet.open) sheet.showModal();
  wire?.($('.body', sheet));
}
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
// Keep sheets above the iPhone keyboard.
const vv = window.visualViewport;
const lift = () => {
  const kb = Math.max(0, innerHeight - vv.height - vv.offsetTop);
  sheet.style.marginBottom = kb + 'px';
  sheet.style.maxHeight = vv.height * .92 + 'px';
  const sh = $('.sh', sheet); if (sh) sh.style.maxHeight = vv.height * .92 + 'px';
};
if (vv) { vv.addEventListener('resize', lift); vv.addEventListener('scroll', lift); }

async function share(text, title) {
  if (navigator.share) {
    try { await navigator.share({ text, title }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Couldn’t copy. Select the text and copy it by hand.'); }
}
async function giveFile(file) {
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
async function removeWithUndo(store, item, label, after) {
  await db.del(store, item.id); after();
  toast(`${label} deleted`, 'Undo', async () => { await db.put(store, item); route(); });
}

/* ---------- rhymes ---------- */
function rhymeSheet(word, insert) {
  let size = 0;
  openSheet('Rhymes', `<input class="field" id="rw" value="${esc(word)}" placeholder="Type a word" aria-label="Word to rhyme" autocapitalize="none" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search">
    <div class="tabs2" role="group" aria-label="Syllables">${['Any length', '1', '2', '3+'].map((t, i) => `<button data-n="${i}" aria-pressed="${!i}" ${i ? `aria-label="${t} syllables"` : ''}>${t}</button>`).join('')}</div><div id="out"></div>`, b => {
    const out = $('#out', b), inp = $('#rw', b);
    const draw = () => {
      const w = (snd.tokens(inp.value).pop() || '');
      if (!w) { out.innerHTML = '<p class="soft">Type any word to see what rhymes with it.</p>'; return; }
      if (!snd.ready()) { out.innerHTML = '<p class="soft">The word list is still loading. Try again in a moment.</p>'; return; }
      const r = snd.rhymes(w);
      if (!r) { out.innerHTML = `<p class="soft">No match for “${esc(w)}.” Try spelling it the way it sounds.</p>`; return; }
      const fits = x => !size || (size === 3 ? x.n >= 3 : x.n === size);
      const n = snd.syllables(w);
      out.innerHTML = `<p class="soft">${esc(w)} has ${pl(n, 'syllable')}.${r.guessed ? ' It isn’t in the dictionary, so these go by its spelling.' : ''} Tap a word to ${insert ? 'add it to your poem' : 'follow it'}.</p>` +
        [['perfect', 'Rhymes', 240], ['near', 'Near rhymes', 90], ['vowel', 'Same vowel sound', 60]].map(([k, t, max]) => {
          const l = r[k].filter(fits).slice(0, max);
          return l.length ? `<h3>${t}</h3><div class="words">${l.map(x => `<button data-w="${esc(x.w)}">${esc(x.w)}</button>`).join('')}</div>`
            : k === 'perfect' ? `<h3>${t}</h3><p class="soft">No full rhymes${size ? ' at this length' : ''}. Near rhymes may serve you better.</p>` : '';
        }).join('');
    };
    let t; inp.oninput = () => { clearTimeout(t); t = setTimeout(draw, 180); };
    inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
    b.onclick = e => {
      const s = e.target.closest('[data-n]'), w = e.target.closest('[data-w]');
      if (s) { size = +s.dataset.n; $$('[data-n]', b).forEach(x => x.setAttribute('aria-pressed', x === s)); draw(); }
      if (w && insert) { insert(w.dataset.w); sheet.close(); toast(`Added “${w.dataset.w}”`); }
      else if (w) { inp.value = w.dataset.w; draw(); b.scrollTop = 0; }
    };
    draw();
  });
}

/* ---------- recording ---------- */
let rec = null;
async function record(poem) {
  if (rec) return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast('This browser can’t record. On iPhone, use Safari or the Home Screen app.');
  let stream;
  rec = {};
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { rec = null; return toast(e.name === 'NotAllowedError' ? 'Microphone is off for this app. Allow it in Settings, under Safari, then Microphone.' : 'No microphone found.'); }
  const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(t => MediaRecorder.isTypeSupported(t));
  let m;
  try { m = new MediaRecorder(stream, type ? { mimeType: type } : undefined); }
  catch { rec = null; stream.getTracks().forEach(t => t.stop()); return toast('Recording couldn’t start. Close other apps using the microphone and try again.'); }
  const chunks = [], t0 = Date.now();
  rec = { m, keep: true };
  m.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  // iOS can end a recording itself (a phone call, for one), so saving happens here, not in the button.
  m.onstop = async () => {
    const { keep } = rec, secs = (Date.now() - t0) / 1000;
    clearInterval(tick); stream.getTracks().forEach(t => t.stop()); rec = null; recbar.hidden = true;
    if (!keep || !chunks.length) return;
    try {
      const mime = m.mimeType || type || 'audio/mp4';
      const audio = await new Blob(chunks, { type: mime }).arrayBuffer();
      await db.put('takes', { id: db.uid(), poem: poem?.id || null, name: poem ? poemName(poem) : 'Voice note', made: Date.now(), edited: Date.now(), secs, mime, audio });
      toast('Recording saved');
      if (location.hash === '#/recordings') route(); else cur?.refreshTakes?.();
    } catch (e) { oops(e); }
  };
  m.start(1000);
  recbar.innerHTML = `<span>Recording 0:00</span><button data-x>Discard</button><button class="stop">Save</button>`;
  recbar.hidden = false;
  const lab = $('span', recbar);
  const tick = setInterval(() => { lab.textContent = `Recording ${clock((Date.now() - t0) / 1000)}`; }, 500);
  stream.getAudioTracks()[0].onended = () => { if (m.state !== 'inactive') m.stop(); };
  $('[data-x]', recbar).onclick = () => { rec.keep = false; m.stop(); };
  $('.stop', recbar).onclick = () => { if (m.state !== 'inactive') m.stop(); };
}

let urls = [];
const freeUrls = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; };
const takeRow = t => {
  const u = URL.createObjectURL(new Blob([t.audio], { type: t.mime })); urls.push(u);
  return `<li data-id="${t.id}"><div class="n"><b>${clock(t.secs)}</b>${esc(day(t.made))}</div><div class="b"><span class="t">${esc(t.name)}</span><audio controls preload="metadata" src="${u}"></audio>
    <div class="acts"><button data-a="name">Rename</button><button data-a="send">Share</button><button data-a="del">Delete</button></div></div></li>`;
};
function wireTakes(ul, takes, redraw) {
  ul.onclick = async e => {
    const a = e.target.closest('[data-a]'); if (!a) return;
    const t = takes.find(x => x.id === a.closest('li').dataset.id);
    if (a.dataset.a === 'del') removeWithUndo('takes', t, 'Recording', redraw);
    if (a.dataset.a === 'send') giveFile(new File([t.audio], `${t.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'recording'}.${/mp4/.test(t.mime) ? 'm4a' : 'webm'}`, { type: t.mime.split(';')[0] }));
    if (a.dataset.a === 'name') openSheet('Rename recording', `<input class="field" id="nm" aria-label="Name" value="${esc(t.name)}"><div class="btns"><button class="btn">Save name</button></div>`, b => {
      $('.btn', b).onclick = async () => { t.name = $('#nm', b).value.trim() || t.name; t.edited = Date.now(); await db.put('takes', t); sheet.close(); redraw(); };
    });
  };
}

/* ---------- poems ---------- */
const poemName = p => p.title.trim() || p.body.split('\n').find(l => l.trim())?.trim().slice(0, 60) || 'Untitled';
async function newPoem(over = {}) {
  const p = { id: db.uid(), title: '', body: '', form: null, prompt: null, made: Date.now(), edited: Date.now(), ...over };
  try { await db.put('poems', p); } catch (e) { return oops(e); }
  location.hash = '#/poem/' + p.id;
}
const seg = here => `<div class="tabs2">${[['Poems', '#/poems'], ['Recordings', '#/recordings']].map(([t, h]) => `<button data-go="${h}" aria-pressed="${t === here}">${t}</button>`).join('')}</div>`;
const wireSeg = () => $$('[data-go]', view).forEach(b => b.onclick = () => location.replace(b.dataset.go));
const topRow = t => `<div class="head"><h1>${t}</h1><div class="pair"><button class="icon" id="rh" aria-label="Find a rhyme">${icon('find')}</button><button class="icon" id="set" aria-label="Backup and settings">${icon('gear')}</button></div></div>`;
const wireTop = () => { $('#rh').onclick = () => rhymeSheet(''); $('#set').onclick = settings; };

const installNote = () => standalone ? '' : /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ?
  `<div class="note"><b>Add it to your Home Screen before you write</b><p>The Home Screen app keeps its own notebook. Poems you write here in the browser won’t carry over, and Safari can clear them after a week away.</p><ol><li>Tap the Share button.</li><li>Tap Add to Home Screen, then Add.</li><li>Open Stray Line from its new icon.</li></ol></div>` : '';

async function poemsView() {
  const ps = (await db.all('poems')).sort(newest);
  view.innerHTML = topRow('Notebook') + installNote() + seg('Poems') +
    `<div class="in"><button class="btn" id="new">New poem</button></div><div class="grp">${ps.length ? pl(ps.length, 'poem') : ''}</div>` +
    (ps.length ? `<ul class="rows">${ps.map(p => {
      const ls = p.body.split('\n').filter(l => l.trim()), first = p.title.trim() ? ls[0] : ls[1];
      return `<li><div class="n"><b>${ls.length}</b>${ls.length === 1 ? 'line' : 'lines'}</div><a class="b" href="#/poem/${p.id}"><span class="t clip">${esc(poemName(p))}</span><span class="p clip">${esc(first || 'Nothing after this yet')}</span><span class="p">${esc(day(p.edited))}${p.form ? ' · ' + esc(form(p.form)?.name) : ''}</span></a></li>`;
    }).join('')}</ul>` : `<div class="empty"><p>Your poems will be listed here.</p><p class="soft">Start with a blank page, or let today’s prompt pick the subject.</p></div>`);
  wireTop(); wireSeg();
  $('#new').onclick = () => newPoem();
}
async function recordingsView() {
  const ts = (await db.all('takes')).sort((a, b) => b.made - a.made);
  view.innerHTML = topRow('Notebook') + seg('Recordings') + `<div class="in"><button class="btn" id="rec">Record a voice note</button></div><div class="grp"></div>` +
    (ts.length ? `<ul class="rows" id="tk">${ts.map(takeRow).join('')}</ul>` : `<div class="empty"><p>No recordings yet.</p><p class="soft">Record here, or open a poem and tap the microphone to keep the take with it.</p></div>`);
  wireTop(); wireSeg();
  $('#rec').onclick = () => record(null);
  if (ts.length) wireTakes($('#tk'), ts, route);
}

/* ---------- editor ---------- */
let cur = null; // the open poem: { flush, refreshTakes }
async function poemView(id) {
  const p = await db.get('poems', id);
  if (!p) return location.replace('#/poems');
  view.innerHTML = `<div class="bar"><button class="icon" id="bk" aria-label="Back to poems">${icon('back')}</button><span class="sp"></span>
      <button class="txt" id="rh">Rhymes</button><button class="txt" id="ln">Lines</button><button class="icon" id="mc" aria-label="Record this poem">${icon('mic')}</button><button class="icon" id="mo" aria-label="More">${icon('more')}</button></div>
    <input class="title" id="ti" placeholder="Title" aria-label="Title" autocomplete="off" enterkeyhint="next">
    <div class="hint" id="hi"></div>
    <div class="pad"><div class="mirror" aria-hidden="true"></div><textarea id="bo" aria-label="Poem" placeholder="Start anywhere" autocapitalize="sentences" spellcheck="true"></textarea></div>
    <div id="tks"></div>`;
  const ti = $('#ti'), bo = $('#bo'), mi = $('.mirror'), hi = $('#hi');
  ti.value = p.title; bo.value = p.body;
  let sel = p.body.length, dirty = false, timer;

  const flush = async () => {
    clearTimeout(timer);
    if (!dirty) return;
    dirty = false; p.title = ti.value; p.body = bo.value; p.edited = Date.now();
    try { await db.put('poems', p); } catch (e) { dirty = true; oops(e); }
  };
  const changed = () => { dirty = true; clearTimeout(timer); timer = setTimeout(flush, 350); draw(); };

  function goal(i) { // target for the i-th written line
    const f = form(p.form); if (!f) return null;
    const n = (f.words || f.syl)?.[i];
    return n ? { n, words: !!f.words, slack: f.loose || 0 } : null;
  }
  function draw() {
    const lines = bo.value.split('\n'), sch = snd.ready() ? snd.scheme(lines) : [];
    let i = -1;
    mi.innerHTML = lines.map((l, k) => {
      if (!l.trim()) return `<div>\u200b</div>`;
      i++;
      const g = goal(i), n = g?.words ? snd.tokens(l).length : snd.lineSyllables(l);
      const c = !g ? '' : Math.abs(n - g.n) <= g.slack ? ' ok' : n > g.n ? ' over' : '';
      return `<div>${snd.ready() && n ? `<i class="s${c}">${g ? `${n}/${g.n}` : n}</i>` : ''}${esc(l)}<i class="r">${sch[k] || ''}</i></div>`;
    }).join('');
    bo.style.height = 'auto'; bo.style.height = Math.max(bo.scrollHeight, mi.scrollHeight) + 'px';
    hint();
  }
  function hint() {
    const f = form(p.form), before = bo.value.slice(0, sel);
    const lines = bo.value.split('\n').filter(l => l.trim()), start = before.lastIndexOf('\n') + 1;
    const i = before.slice(0, start).split('\n').filter(l => l.trim()).length;
    let h = '';
    if (f) {
      const g = goal(i), bits = [];
      if (f.lines && i >= f.lines) bits.push(`That’s all ${f.lines} lines.`);
      else {
        if (g) bits.push(`${g.slack ? 'about ' : ''}${g.n} ${g.words ? 'words' : 'syllables'}`);
        let m = f.map?.[i];
        const r = m?.match(/^(repeat|echo) line (\d+)$/);
        if (r && lines[r[2] - 1]) m += `: “${lines[r[2] - 1].trim()}”`;
        const e = m?.match(/^end on word (\d)$/);
        if (e && i < 6) m = 'choose an end word you can live with';
        else if (e && lines[e[1] - 1]) m = `end on “${snd.tokens(lines[e[1] - 1]).pop() || ''}”`;
        if (m) bits.push(m);
        bits[0] = `line ${i + 1}${f.lines ? ` of ${f.lines}` : ''}${bits.length ? ': ' + bits[0] : ''}`;
      }
      h = `<b>${esc(f.name)}</b>, ${esc(bits.join(', '))}`;
      if (f.lines && i >= f.lines) h = `<b>${esc(f.name)}.</b> ${esc(bits[0])}`;
      const long = f.max && snd.tokens(lines[i] || '').filter(w => w.length > f.max);
      if (long?.length) h += `. Over ${f.max} letters: ${esc(long.join(', '))}`;
    } else if (p.prompt) h = esc(p.prompt);
    hi.innerHTML = h || (lines.length ? `${pl(lines.length, 'line')}, ${pl(lines.reduce((a, l) => a + snd.tokens(l).length, 0), 'word')}` : 'Syllables count in the left margin. Rhymes are lettered on the right.');
  }
  const track = () => { if (document.activeElement === bo) { sel = bo.selectionStart; hint(); } };
  const insert = (text, line) => {
    const a = bo.value.slice(0, sel), b = bo.value.slice(sel);
    let s = text;
    if (line) s = (a && !a.endsWith('\n') ? '\n' : '') + s + (b && !b.startsWith('\n') ? '\n' : '');
    else s = (a && !/\s$/.test(a) ? ' ' : '') + s + (b && !/^[\s.,;:!?]/.test(b) ? ' ' : '');
    bo.value = a + s + b; sel += s.length; bo.setSelectionRange(sel, sel); changed();
  };
  const rhymeTarget = () => {
    if (bo.selectionStart !== bo.selectionEnd) return snd.tokens(bo.value.slice(bo.selectionStart, bo.selectionEnd)).pop() || '';
    const upto = bo.value.slice(0, sel), after = bo.value.slice(sel).match(/^[\p{L}\p{M}'’]*/u)[0];
    if (/[\p{L}\p{M}'’]$/u.test(upto) && after) return snd.tokens(upto + after).pop() || ''; // caret inside a word
    if (!upto.slice(upto.lastIndexOf('\n') + 1).trim()) { // on a fresh line, go to the line the form says to rhyme with
      const done = upto.split('\n').filter(l => l.trim()), map = form(p.form)?.map || [], want = map[done.length];
      if (want?.startsWith('rhyme ')) for (let i = done.length - 1; i >= 0; i--) if (map[i] === want) return snd.tokens(done[i]).pop() || '';
    }
    return snd.tokens(upto).pop() || snd.tokens(bo.value).pop() || '';
  };
  bo.oninput = () => { sel = bo.selectionStart; changed(); };
  ['keyup', 'click', 'select', 'focus'].forEach(e => bo.addEventListener(e, track));
  ti.oninput = changed;
  ti.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); bo.focus(); } };
  $('#bk').onclick = () => { location.hash = '#/poems'; };
  $('#rh').onclick = () => rhymeSheet(rhymeTarget(), w => insert(w));
  $('#mc').onclick = async () => { await flush(); record(p); };
  $('#ln').onclick = async () => {
    const ls = (await db.all('lines')).sort(newest);
    openSheet('Stray lines', ls.length ? `<p class="soft">Tap one to place it where your cursor was. It stays in your list too.</p><ul class="rows">${ls.map(l => `<li><button class="b poemline" data-id="${l.id}">${esc(l.text)}</button></li>`).join('')}</ul>`
      : '<p>No stray lines saved yet.</p><p class="soft">Keep loose ones under the Lines tab and they’ll be waiting here.</p>', b => {
      b.onclick = e => { const x = e.target.closest('[data-id]'); if (x) { insert(ls.find(l => l.id === x.dataset.id).text, true); sheet.close(); toast('Line added'); } };
    });
  };
  $('#mo').onclick = () => openSheet('This poem', `<h3>Form</h3><select class="field" id="fo" aria-label="Form"><option value="">No form</option>${FORMS.map(f => `<option value="${f.id}" ${f.id === p.form ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select>
    <div class="btns"><button class="btn" data-a="share">Share poem</button><button class="btn line" data-a="rules" ${p.form ? '' : 'hidden'}>Read the rules</button><button class="btn line" data-a="stray">Move to stray lines</button><button class="btn bad" data-a="del">Delete poem</button></div>`, b => {
    $('#fo', b).onchange = e => { p.form = e.target.value || null; $('[data-a=rules]', b).hidden = !p.form; changed(); };
    b.onclick = async e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      await flush();
      if (a === 'share') share([p.title.trim(), p.body.trimEnd()].filter(Boolean).join('\n\n'), poemName(p));
      if (a === 'rules') { sheet.close(); location.hash = '#/form/' + p.form; }
      if (a === 'del') { sheet.close(); cur = null; removeWithUndo('poems', { ...p }, 'Poem', () => { location.hash = '#/poems'; }); }
      if (a === 'stray') {
        const t = (p.body.trim() || p.title.trim()); if (!t) return toast('There’s nothing here to move yet.');
        await db.put('lines', { id: db.uid(), text: t, made: Date.now(), edited: Date.now() });
        sheet.close(); cur = null; await db.del('poems', p.id); location.hash = '#/lines'; toast('Moved to stray lines');
      }
    };
  });
  const refreshTakes = async () => {
    const ts = (await db.all('takes')).filter(t => t.poem === id).sort((a, b) => b.made - a.made);
    const el = $('#tks'); if (!el) return;
    freeUrls();
    el.innerHTML = ts.length ? `<div class="grp">Recordings</div><ul class="rows">${ts.map(takeRow).join('')}</ul>` : '';
    if (ts.length) wireTakes($('.rows', el), ts, refreshTakes);
  };
  cur = {
    flush, refreshTakes, redraw: draw,
    async leave() { await flush(); if (!bo.value.trim() && !ti.value.trim() && !(await db.all('takes')).some(t => t.poem === id)) await db.del('poems', id); },
  };
  draw(); refreshTakes();
  if (!p.body && !p.title) bo.focus();
}

/* ---------- stray lines ---------- */
async function linesView() {
  const ls = (await db.all('lines')).sort(newest);
  view.innerHTML = `<div class="head"><h1>Stray lines</h1></div><div class="in"><textarea class="field" id="nl" rows="2" aria-label="New stray line" placeholder="Catch it before it’s gone"></textarea><div class="btns"><button class="btn" id="keep">Keep this line</button></div></div><div class="grp">${ls.length ? pl(ls.length, 'line') + ' kept' : ''}</div>` +
    (ls.length ? `<ul class="rows">${ls.map(l => `<li><div class="n"><b>${snd.ready() ? snd.lineSyllables(l.text) : ''}</b>syl.</div><button class="b" data-id="${l.id}"><span class="poemline">${esc(l.text)}</span><span class="p">${esc(day(l.made))}</span></button></li>`).join('')}</ul>`
      : '<div class="empty"><p>Lines that don’t have a poem yet live here.</p><p class="soft">When you’re writing, tap Lines at the top of a poem to drop one in.</p></div>');
  const nl = $('#nl');
  nl.value = sessionStorage.draftLine || '';
  nl.oninput = () => { sessionStorage.draftLine = nl.value; };
  $('#keep').onclick = async () => {
    const text = nl.value.trim(); if (!text) return nl.focus();
    try { await db.put('lines', { id: db.uid(), text, made: Date.now(), edited: Date.now() }); } catch (e) { return oops(e); }
    delete sessionStorage.draftLine; route(); toast('Kept');
  };
  view.onclick = e => {
    const x = e.target.closest('.rows [data-id]'); if (!x) return;
    const l = ls.find(v => v.id === x.dataset.id);
    openSheet('Stray line', `<textarea class="field" id="ed" rows="4" aria-label="Line">${esc(l.text)}</textarea><div class="btns"><button class="btn" data-a="save">Save</button><button class="btn line" data-a="poem">Start a poem with it</button><button class="btn line" data-a="share">Share</button><button class="btn bad" data-a="del">Delete</button></div>`, b => {
      b.onclick = async ev => {
        const a = ev.target.closest('[data-a]')?.dataset.a; if (!a) return;
        const text = $('#ed', b).value.trim() || l.text;
        if (a === 'share') return share(text);
        sheet.close();
        if (a === 'save') { await db.put('lines', { ...l, text, edited: Date.now() }); route(); }
        if (a === 'poem') newPoem({ body: text });
        if (a === 'del') removeWithUndo('lines', l, 'Line', route);
      };
    });
  };
}

/* ---------- today ---------- */
async function todayView() {
  const now = new Date(), t = promptFor(now), full = `${t.text} ${t.twist}`;
  const mine = (await db.all('poems')).filter(p => p.prompt).sort(newest);
  const past = [1, 2, 3, 4, 5, 6].map(n => { const d = new Date(now); d.setDate(d.getDate() - n); return [d, promptFor(d)]; });
  view.innerHTML = `<div class="head"><h1>Today</h1></div><div class="in"><p class="soft">${esc(now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }))}</p><p class="prompt">${esc(t.text)}</p><p class="twist">If you want a harder road: ${esc(t.twist[0].toLowerCase() + t.twist.slice(1))}</p>
    <div class="btns">${mine.some(p => p.prompt === full) ? `<a class="btn" id="cont" href="#/poem/${mine.find(p => p.prompt === full).id}">Continue your poem</a>` : '<button class="btn" id="go">Write to this</button>'}</div></div>
    <div class="grp">Earlier this week</div><ul class="rows">${past.map(([d, q], i) => `<li><div class="n"><b>${d.getDate()}</b>${d.toLocaleDateString(undefined, { month: 'short' })}</div><button class="b poemline" data-i="${i}">${esc(q.text)}</button></li>`).join('')}</ul>`;
  $('#go')?.addEventListener('click', () => newPoem({ prompt: full }));
  $('.rows').onclick = e => { const b = e.target.closest('[data-i]'); if (b) { const q = past[b.dataset.i][1]; newPoem({ prompt: `${q.text} ${q.twist}` }); } };
}

/* ---------- forms ---------- */
function formsView() {
  view.innerHTML = `<div class="head"><h1>Forms</h1></div><div class="in"><p class="soft">${FORMS.length} shapes to pour a poem into. The margin shows how many lines each one takes.</p></div>` +
    [...new Set(FORMS.map(f => f.group))].map(g => `<div class="grp">${g}</div><ul class="rows">${FORMS.filter(f => f.group === g).map(f => `<li><div class="n"><b>${f.lines || '–'}</b>${f.lines ? 'lines' : 'any'}</div><a class="b" href="#/form/${f.id}"><span class="t">${esc(f.name)}</span><span class="p">${esc(f.about.split('. ')[0].replace(/\.$/, ''))}.</span></a></li>`).join('')}</ul>`).join('');
}
function formView(id) {
  const f = form(id); if (!f) return location.replace('#/forms');
  const map = f.lines && (f.map || f.syl) ? Array.from({ length: f.lines }, (_, i) => [f.syl && `${f.loose ? 'about ' : ''}${f.syl[i]} syllables`, f.map?.[i]].filter(Boolean).join(', ')) : [];
  view.innerHTML = `<div class="bar"><button class="icon" id="bk" aria-label="Back">${icon('back')}</button></div><div class="sec"><h1>${esc(f.name)}</h1><p class="twist">${esc(f.about)}</p></div>
    <div class="sec"><h2>How it works</h2><ul class="rules">${f.rules.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>
    <div class="sec"><h2>Example</h2>${f.excerpt ? `<p class="soft">${esc(f.excerpt)}</p>` : ''}<p class="ex">${esc(f.example)}</p></div>
    <div class="sec"><h2>Try it</h2><p class="twist">${esc(f.start)}</p><div class="btns"><button class="btn" id="go">Write one</button></div></div>
    ${map.length ? `<div class="sec"><h2>Line by line</h2><dl class="map">${map.map((m, i) => `<dt>${i + 1}</dt><dd>${esc(m)}</dd>`).join('')}</dl></div>` : ''}`;
  $('#bk').onclick = () => history.length > 1 ? history.back() : location.replace('#/forms');
  $('#go').onclick = () => newPoem({ form: f.id });
}

/* ---------- open calls ---------- */
let callData, callFilter = 'all';
async function callsView() {
  view.innerHTML = '<div class="head"><h1>Open calls</h1></div><div class="in"><p class="soft">Loading calls…</p></div>';
  try { callData = await (await fetch('calls.json')).json(); } catch { /* keep the last copy */ }
  if (location.hash !== '#/calls') return;
  if (!callData) { view.innerHTML = '<div class="head"><h1>Open calls</h1></div><div class="in"><p>The list didn’t load.</p><div class="btns"><button class="btn" id="re">Try again</button></div></div>'; $('#re').onclick = callsView; return; }
  const mine = new Map((await db.all('calls')).map(c => [c.id, c]));
  const now = new Date(), today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const at = s => Date.parse(s + 'T00:00:00Z');
  const fmt = (s, o) => new Date(at(s)).toLocaleDateString(undefined, { timeZone: 'UTC', ...o });
  const row = c => {
    const m = mine.get(c.id) || {}, left = c.deadline ? Math.round((at(c.deadline) - today) / 864e5) : null;
    const when = m.sent ? `Sent ${day(m.sent)}` : c.opens && at(c.opens) > today ? `Opens ${fmt(c.opens, { month: 'long', day: 'numeric' })}` : left === null ? 'Always open' : left === 0 ? 'Closes today' : left === 1 ? 'Closes tomorrow' : `${left} days left`;
    return `<li data-id="${esc(c.id)}"><div class="n ${left !== null && left <= 7 && !m.sent ? 'soon' : ''}">${c.deadline ? `<b>${fmt(c.deadline, { day: 'numeric' })}</b>${fmt(c.deadline, { month: 'short' })}` : '<b>–</b>open'}</div><div class="b"><span class="t">${esc(c.name)}</span><span class="p">${esc(when)} · ${esc(c.fee)}</span><p class="soft">${esc(c.note)}</p>
      <div class="acts"><a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">Read the guidelines</a><button data-a="save" aria-pressed="${!!m.saved}">${m.saved ? 'Saved ✓' : 'Save'}</button><button data-a="sent" aria-pressed="${!!m.sent}">${m.sent ? 'Undo sent' : 'I sent work'}</button></div></div></li>`;
  };
  const draw = () => {
    const live = callData.calls.filter(c => !c.deadline || at(c.deadline) >= today || mine.get(c.id)?.sent)
      .filter(c => callFilter === 'free' ? c.free : callFilter === 'mine' ? mine.get(c.id)?.saved || mine.get(c.id)?.sent : true)
      .sort((a, b) => (a.deadline || '9') < (b.deadline || '9') ? -1 : 1);
    view.innerHTML = `<div class="head"><h1>Open calls</h1></div><div class="tabs2">${[['all', 'All'], ['free', 'Free to enter'], ['mine', 'Mine']].map(([k, t]) => `<button data-f="${k}" aria-pressed="${k === callFilter}">${t}</button>`).join('')}</div>` +
      (live.length ? `<ul class="rows">${live.map(row).join('')}</ul>` : `<div class="empty"><p>${callFilter === 'mine' ? 'Save a call or mark it sent, and it will show up here.' : 'Every call on this list has closed. New ones will appear when the list is updated.'}</p></div>`) +
      `<div class="sec"><p class="soft">List checked ${fmt(callData.checked, { month: 'long', day: 'numeric', year: 'numeric' })}. Dates and fees change, so read the guidelines before you send. Closed calls drop off by themselves.</p></div>`;
  };
  draw();
  view.onclick = async e => {
    const f = e.target.closest('[data-f]'), a = e.target.closest('[data-a]');
    if (f) { callFilter = f.dataset.f; draw(); }
    if (a) {
      const id = a.closest('li').dataset.id, m = mine.get(id) || { id };
      if (a.dataset.a === 'save') m.saved = !m.saved; else m.sent = m.sent ? null : Date.now();
      m.edited = Date.now(); mine.set(id, m); await db.put('calls', m).catch(oops); draw();
    }
  };
}

/* ---------- backup and settings ---------- */
async function settings() {
  const last = (await db.get('meta', 'backup'))?.at;
  openSheet('Backup and privacy', `<p>Your poems, lines and recordings stay on this phone. There’s no account, and nothing is uploaded.</p>
    <p>That also means a lost phone is a lost notebook. Deleting the app deletes your work. Save a backup to Files or iCloud Drive now and then.</p>
    <p class="soft">${last ? 'Last backup: ' + esc(new Date(last).toLocaleDateString(undefined, { dateStyle: 'long' })) : 'You haven’t made a backup yet.'}</p>
    <div class="btns"><button class="btn" id="bu">Save a backup</button><button class="btn line" id="rs">Restore a backup</button></div><input type="file" id="fi" accept=".json,application/json" hidden>
    <h3>Credits</h3><p class="soft">Pronunciations come from the CMU Pronouncing Dictionary, © Carnegie Mellon University. Word choice uses the SCOWL and SUBTLEX-US word lists. Counts are a guide, and your ear has the last word.</p>`, b => {
    let file = null; const bu = $('#bu', b);
    // Prepare first, share on the second tap if needed: iPhone only allows sharing right after a tap.
    db.backup().then(s => { file = new File([s], `stray-line-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' }); }).catch(oops);
    bu.onclick = async () => {
      if (!file) return toast('Still gathering your work. Try again in a moment.');
      if (await giveFile(file)) { await db.put('meta', { id: 'backup', at: Date.now() }); sheet.close(); toast('Backup made'); }
    };
    $('#rs', b).onclick = () => $('#fi', b).click();
    $('#fi', b).onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try { const n = await db.restore(await f.text()); sheet.close(); route(); toast(n ? `Restored ${pl(n, 'item')}` : 'Everything in that backup is already here'); }
      catch (err) { console.error(err); toast('That file isn’t a Stray Line backup.'); }
    };
  });
}

/* ---------- routing ---------- */
const TABS = [['poems', 'Notebook'], ['lines', 'Lines'], ['today', 'Today'], ['forms', 'Forms'], ['calls', 'Calls']];
tabs.innerHTML = TABS.map(([k, t]) => `<a href="#/${k}">${icon(k)}${t}</a>`).join('');
let turn = 0;
async function route() {
  const me = ++turn;
  if (sheet.open) sheet.close();
  const c = cur; cur = null; if (c) await c.leave?.();
  if (me !== turn) return;
  freeUrls(); view.onclick = null;
  const [, page = 'poems', id] = location.hash.split('/');
  tabs.hidden = page === 'poem';
  const on = { recordings: 'poems', form: 'forms' }[page] || page;
  $$('a', tabs).forEach(a => a.getAttribute('href') === '#/' + on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  await ({ poems: poemsView, recordings: recordingsView, poem: () => poemView(id), lines: linesView, today: todayView, forms: formsView, form: () => formView(id), calls: callsView }[page] || poemsView)();
}
addEventListener('hashchange', () => { route(); scrollTo(0, 0); });
addEventListener('pagehide', () => cur?.flush());
document.addEventListener('visibilitychange', () => { if (document.hidden) cur?.flush(); });
addEventListener('resize', () => cur?.redraw());

(async () => {
  try { await db.open(); }
  catch (e) { console.error(e); view.innerHTML = '<div class="head"><h1>Stray Line</h1></div><div class="in"><p>This browser is blocking storage, so poems can’t be saved. Turn off Private Browsing and open the app again.</p></div>'; tabs.hidden = true; return; }
  await route();
  navigator.storage?.persist?.();
  navigator.serviceWorker?.register('sw.js').catch(console.error);
  try { snd.load(await (await fetch('words.txt')).text()); if (cur) cur.redraw(); else if (location.hash === '#/lines' && !sheet.open && document.activeElement !== $('#nl')) route(); }
  catch (e) { console.error(e); toast('The word list didn’t load. Rhymes and counts need one visit with internet.'); }
})();
