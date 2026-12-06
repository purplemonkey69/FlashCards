(() => {
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY_R = 'rdg.recipes.v1', KEY_S = 'rdg.stats.v1';

const load = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? fb; } catch { return fb; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

let recipes = load(KEY_R, null) || JSON.parse(JSON.stringify(window.DEFAULT_RECIPES));
let stats = load(KEY_S, {});
let tab = 'list', query = '';
let quiz = null;

const persist = () => { save(KEY_R, recipes); save(KEY_S, stats); };
const byName = (a, b) => a.name.localeCompare(b.name, undefined, {sensitivity:'base'});
const isComplete = r => !!(r.method && r.glass);
const st = id => stats[id] || (stats[id] = {right:0, wrong:0, streak:0});
const mastered = r => (stats[r.id]?.streak || 0) >= 2;
const uid = () => 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const ICON = {
  chev: '<svg class="chev" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm8.4 5.1-.1-.1 1.5-1.2a.6.6 0 0 0 .1-.8l-1.8-3.1a.6.6 0 0 0-.8-.2l-1.8.7a8 8 0 0 0-1.4-.8l-.3-1.9a.6.6 0 0 0-.6-.5h-3.6a.6.6 0 0 0-.6.5l-.3 1.9a8 8 0 0 0-1.4.8l-1.8-.7a.6.6 0 0 0-.8.2L3.1 11.5a.6.6 0 0 0 .1.8l1.5 1.2a8 8 0 0 0 0 1.6l-1.5 1.2a.6.6 0 0 0-.1.8l1.8 3.1c.2.3.5.4.8.2l1.8-.7c.4.3.9.6 1.4.8l.3 1.9c0 .3.3.5.6.5h3.6c.3 0 .6-.2.6-.5l.3-1.9c.5-.2 1-.5 1.4-.8l1.8.7c.3.1.6 0 .8-.2l1.8-3.1a.6.6 0 0 0-.1-.8l-1.5-1.2a8 8 0 0 0 0-1.6Z" transform="translate(0 -3)"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5Z"/></svg>'
};

/* ---------- ingredient line: amount | name ---------- */
function ingHTML(line) {
  const m = line.match(/^(\.?\d+(?:[.\/]\d+)?\s*(?:oz|ml|cl)?)\s+(.+)$/i);
  if (m) return `<div class="ing"><span class="amt">${esc(m[1])}</span><span>${esc(m[2])}</span></div>`;
  return `<div class="ing"><span>${esc(line)}</span></div>`;
}
function specHTML(r) {
  const fact = (k, v) => v ? `<div class="fact"><div class="label">${k}</div><div class="v">${esc(v)}</div></div>` : '';
  return `<div class="ings">${r.ingredients.map(ingHTML).join('')}</div>
    <div class="facts">${fact('Garnish', r.garnish)}${fact('Method', r.method)}${fact('Glass', r.glass)}${fact('Ice', r.ice)}</div>`;
}

/* ---------- screens ---------- */
function render() {
  document.querySelectorAll('#nav .pill button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  moveThumb();
  const el = $('#screen');
  if (tab === 'list') el.innerHTML = listHTML();
  else if (tab === 'quiz') { el.innerHTML = ''; renderQuiz(); }
  else el.innerHTML = statsHTML();
  el.classList.toggle('quizzing', tab === 'quiz');
  bind();
  window.scrollTo(0, 0);
}
function moveThumb() {
  const b = document.querySelector('#nav .pill button.on');
  if (b) $('#thumb').style.transform = `translateX(${b.offsetLeft - 8}px)`;
}

function totals() {
  const pool = recipes.filter(isComplete);
  return { pool, m: pool.filter(mastered).length, pts: Object.values(stats).reduce((a, s) => a + (s.right || 0), 0) };
}

function listHTML() {
  const { pool, m, pts } = totals();
  const q = query.trim().toLowerCase();
  const items = recipes.filter(r => !q || r.name.toLowerCase().includes(q) || r.ingredients.join(' ').toLowerCase().includes(q)).sort(byName);
  let body = '', cur = '';
  for (const r of items) {
    const L = r.name[0].toUpperCase();
    if (L !== cur) { cur = L; body += `<div class="letter">${esc(L)}</div>`; }
    const sub = isComplete(r) ? `${r.ingredients.length} ingredients · ${esc(r.glass)}` : 'Incomplete – tap to fill in';
    body += `<button class="row" data-open="${r.id}">
      <div class="hex ${mastered(r) ? 'ok' : ''}">${esc(L)}</div>
      <div style="flex:1"><div class="rname">${esc(r.name)}</div><div class="rsub">${sub}</div></div>${ICON.chev}</button>`;
  }
  if (!items.length) body = '<div class="empty">No matches</div>';
  const pct = pool.length ? Math.round(m / pool.length * 100) : 0;
  return `<div class="top"><h1>Specs</h1><div class="coin"><i>✓</i>${pts}</div></div>
  <div class="card">
    <div class="hero"><div><div class="label">Mastered</div><div class="big">${m}<small> / ${pool.length}</small></div></div>
      <button class="ring" id="startQuiz" aria-label="Start flashcards">${ICON.play}</button></div>
    <div class="bar"><b style="width:${pct}%"></b></div>
  </div>
  <div class="card">
    <div class="label">All recipes · ${recipes.length}</div>
    <input class="search" id="q" type="search" placeholder="Search name or ingredient" value="${esc(query)}" autocomplete="off">
    ${body}
  </div>`;
}

function statsHTML() {
  const { pool, m, pts } = totals();
  const wrong = Object.values(stats).reduce((a, s) => a + (s.wrong || 0), 0);
  const acc = pts + wrong ? Math.round(pts / (pts + wrong) * 100) : 0;
  const rows = pool.slice().sort((a, b) => (st(b.id).wrong - st(b.id).right) - (st(a.id).wrong - st(a.id).right) || byName(a, b))
    .map(r => { const s = st(r.id); return `<button class="srow" data-open="${r.id}" style="width:100%;text-align:left">
      <div class="hex ${mastered(r) ? 'ok' : ''}">${esc(r.name[0].toUpperCase())}</div>
      <div class="rname">${esc(r.name)}</div>
      <div class="score"><b>${s.right}</b> ✓ &nbsp;<b>${s.wrong}</b> ✗</div></button>`; }).join('');
  return `<div class="top"><h1>Progress</h1><button class="gear" id="gear" aria-label="Settings">${ICON.gear}</button></div>
  <div class="card"><div class="label">Accuracy</div><div class="big">${acc}<small>%</small></div>
    <div class="bar"><b style="width:${acc}%"></b></div>
    <div class="note">${pts} right · ${wrong} missed · ${m} of ${pool.length} mastered (2 correct in a row)</div></div>
  <div class="card"><div class="label">Hardest first</div>${rows || '<div class="empty">Play some flashcards first</div>'}</div>`;
}

/* ---------- flashcards ---------- */
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function startQuiz(onlyIds) {
  let pool = recipes.filter(isComplete);
  if (onlyIds) pool = pool.filter(r => onlyIds.includes(r.id));
  quiz = { deck: shuffle(pool.map(r => r.id)), i: 0, missed: [], right: 0 };
  tab = 'quiz'; render();
}
function renderQuiz() {
  const el = $('#screen');
  if (!quiz) return startQuiz();
  if (!quiz.deck.length) { el.innerHTML = `<div class="top"><h1>Flashcards</h1></div><div class="card empty">Add a recipe with a method and glass to start.</div>`; return; }
  if (quiz.i >= quiz.deck.length) {
    el.innerHTML = `<div class="top"><h1>Flashcards</h1></div><div class="card finish">
      <h2>${quiz.right} / ${quiz.deck.length}</h2><p>${quiz.missed.length ? 'Nice run. Drill the ones you missed.' : 'Perfect round!'}</p>
      <div class="btnrow">${quiz.missed.length ? `<button class="pillbtn dark" id="retry">Retry ${quiz.missed.length} missed</button>` : ''}
      <button class="pillbtn ${quiz.missed.length ? '' : 'dark'}" id="again">Shuffle all again</button></div></div>`;
    $('#again')?.addEventListener('click', () => startQuiz());
    $('#retry')?.addEventListener('click', () => startQuiz(quiz.missed));
    return;
  }
  const r = recipes.find(x => x.id === quiz.deck[quiz.i]);
  if (!r) { quiz.i++; return renderQuiz(); }
  const pct = Math.round(quiz.i / quiz.deck.length * 100);
  el.innerHTML = `<div class="qtop"><span>${quiz.i + 1} / ${quiz.deck.length}</span><span>${quiz.right} ✓</span></div>
    <div class="qbar"><b style="width:${pct}%"></b></div>
    <div class="flip" id="flip"><div class="flip-in">
      <div class="face front" id="front"><div class="qname">${esc(r.name)}</div><div class="tap">Tap to reveal</div></div>
      <div class="face back"><h2 class="dname">${esc(r.name)}</h2>${specHTML(r)}</div>
    </div></div>
    <div class="answer hide" id="answer"><button class="miss" id="miss">Missed</button><button class="got" id="got">Got it</button></div>`;
  const flip = $('#flip');
  const toggle = () => { const on = flip.classList.toggle('flipped'); $('#answer').classList.toggle('hide', !on); };
  flip.addEventListener('click', toggle);
  const grade = ok => {
    const s = st(r.id);
    if (ok) { s.right++; s.streak++; quiz.right++; } else { s.wrong++; s.streak = 0; quiz.missed.push(r.id); }
    persist(); quiz.i++; renderQuiz(); window.scrollTo(0, 0);
  };
  $('#miss').addEventListener('click', e => { e.stopPropagation(); grade(false); });
  $('#got').addEventListener('click', e => { e.stopPropagation(); grade(true); });
}

/* ---------- sheets ---------- */
function openSheet(html) { const s = $('#sheet'); s.innerHTML = `<div class="sheet-in">${html}</div>`; s.hidden = false; s.scrollTop = 0; document.body.style.overflow = 'hidden'; }
function closeSheet() { $('#sheet').hidden = true; document.body.style.overflow = ''; render(); }

function openDetail(id) {
  const r = recipes.find(x => x.id === id); if (!r) return;
  openSheet(`<div class="bar-top"><button class="pillbtn" id="back">Back</button><button class="pillbtn dark" id="edit">Edit</button></div>
    <div class="card"><h2 class="dname">${esc(r.name)}</h2>${specHTML(r)}</div>`);
  $('#back').onclick = closeSheet;
  $('#edit').onclick = () => openEdit(id);
}
function openEdit(id) {
  const r = recipes.find(x => x.id === id) || {name:'', ingredients:[], garnish:'', method:'', glass:'', ice:''};
  const isNew = !recipes.some(x => x.id === id);
  openSheet(`<div class="bar-top"><button class="pillbtn" id="cancel">Cancel</button><button class="pillbtn dark" id="save">Save</button></div>
    <div class="card">
      <label class="f"><span>Name</span><input id="f-name" value="${esc(r.name)}" autocapitalize="words"></label>
      <label class="f"><span>Ingredients (one per line, top to bottom)</span><textarea id="f-ing">${esc(r.ingredients.join('\n'))}</textarea></label>
      <label class="f"><span>Garnish</span><input id="f-gar" value="${esc(r.garnish)}"></label>
      <label class="f"><span>Method</span><input id="f-met" value="${esc(r.method)}"></label>
      <label class="f"><span>Glass</span><input id="f-gl" value="${esc(r.glass)}"></label>
      <label class="f"><span>Ice</span><input id="f-ice" value="${esc(r.ice)}"></label>
      ${isNew ? '' : '<button class="pillbtn danger" id="del" style="width:100%;background:var(--chip)">Delete recipe</button>'}
    </div>`);
  $('#cancel').onclick = () => isNew ? closeSheet() : openDetail(id);
  $('#save').onclick = () => {
    const name = $('#f-name').value.trim();
    if (!name) { $('#f-name').focus(); return; }
    const data = { name, ingredients: $('#f-ing').value.split('\n').map(s => s.trim()).filter(Boolean),
      garnish: $('#f-gar').value.trim(), method: $('#f-met').value.trim(), glass: $('#f-gl').value.trim(), ice: $('#f-ice').value.trim() };
    if (isNew) { recipes.push({ id: uid(), ...data }); } else { Object.assign(r, data); }
    persist(); quiz = null;
    isNew ? closeSheet() : openDetail(id);
    if (!isNew) render();
  };
  $('#del')?.addEventListener('click', () => {
    if (!confirm(`Delete ${r.name}?`)) return;
    recipes = recipes.filter(x => x.id !== id); delete stats[id]; persist(); quiz = null; closeSheet();
  });
}
function openSettings() {
  openSheet(`<div class="bar-top"><button class="pillbtn" id="back">Done</button></div>
    <div class="card"><div class="label">Backup</div>
      <div class="note">Your edits live on this phone. Copy the backup text somewhere safe (Notes works) to keep it, or paste a backup below to restore.</div>
      <label class="f" style="margin-top:14px"><span>Backup text</span><textarea id="bk" style="min-height:140px;font-size:16px"></textarea></label>
      <div class="btnrow"><button class="pillbtn dark" id="copy">Copy backup</button><button class="pillbtn" id="restore">Restore from text above</button></div></div>
    <div class="card"><div class="label">Reset</div><div class="btnrow" style="margin-top:12px">
      <button class="pillbtn" id="rs">Reset progress &amp; stats</button>
      <button class="pillbtn danger" id="rr">Restore original recipes</button></div></div>`);
  $('#bk').value = JSON.stringify({ recipes, stats });
  $('#back').onclick = closeSheet;
  $('#copy').onclick = async () => { const t = $('#bk'); t.value = JSON.stringify({ recipes, stats }); try { await navigator.clipboard.writeText(t.value); alert('Copied!'); } catch { t.select(); alert('Select all and copy the text.'); } };
  $('#restore').onclick = () => {
    try { const d = JSON.parse($('#bk').value); if (!Array.isArray(d.recipes)) throw 0; recipes = d.recipes; stats = d.stats || {}; persist(); quiz = null; alert('Restored'); closeSheet(); }
    catch { alert('That backup text did not look right.'); }
  };
  $('#rs').onclick = () => { if (confirm('Reset all progress?')) { stats = {}; persist(); quiz = null; closeSheet(); } };
  $('#rr').onclick = () => { if (confirm('Replace ALL recipes with the original list? Your edits will be lost.')) { recipes = JSON.parse(JSON.stringify(window.DEFAULT_RECIPES)); stats = {}; persist(); quiz = null; closeSheet(); } };
}

/* ---------- wiring ---------- */
function bind() {
  document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openDetail(b.dataset.open));
  $('#startQuiz')?.addEventListener('click', () => startQuiz());
  $('#gear')?.addEventListener('click', openSettings);
  const q = $('#q');
  if (q) q.addEventListener('input', () => {
    query = q.value; const pos = q.selectionStart;
    $('#screen').innerHTML = listHTML(); bind();
    const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos);
  });
}
document.querySelectorAll('#nav .pill button').forEach(b => b.addEventListener('click', () => {
  tab = b.dataset.tab; if (tab === 'quiz' && (!quiz || quiz.i >= quiz.deck.length)) quiz = null; render();
}));
$('#fab').addEventListener('click', () => openEdit('__new__'));
window.addEventListener('resize', moveThumb);

if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
render();
})();
