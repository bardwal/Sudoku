// Sudoku – cała logika aplikacji: gry, widoki, plansza, kopia zapasowa.
'use strict';

const VERSION = '0.1.0';
const CHANGES = [
  { v: '0.1.0', date: '22 grudnia 2026', items: [
    'Pierwsza wersja jako aplikacja na telefon (ikonka na ekranie, działa bez internetu).',
    'Lista gier: wiele gier naraz, postęp i miniatury, osobno ukończone.',
    'Nowa gra z linku, z kodu albo wpisana ręcznie.',
    'Notatki (małe cyferki) i kolorowanie kandydatów w dwóch parach kolorów.',
    'Wysyłanie gry linkiem, np. na WhatsAppie.',
    'Kopia zapasowa do pliku.'
  ] }
];
const KEY = 'sudoku-pwa';
const STARTERS = [
  { name: 'Trudne (z gazety)', given: '700000052010023000060000800093000140000406000000210000009000030000087060480000009' },
  { name: 'Trening: Simple Coloring', given: '000020500049307000507000130000000380900080001075000000053000904000501870008090000' }
];
const CNAME = { A1: 'zielony', A2: 'niebieski', B1: 'pomarańczowy', B2: 'fioletowy' };

const $ = s => document.querySelector(s);
const R = i => (i / 9) | 0, C = i => i % 9, B = i => ((R(i) / 3) | 0) * 3 + ((C(i) / 3) | 0);
const peer = (i, j) => i !== j && (R(i) === R(j) || C(i) === C(j) || B(i) === B(j));
const PEERS = Array.from({ length: 81 }, (_, i) => Array.from({ length: 81 }, (_, j) => j).filter(j => peer(i, j)));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Dane ---------- */
let db = { games: [], seen: '' };
function loadDb() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.games)) db = { games: d.games.map(fixGame).filter(Boolean), seen: d.seen || '' };
  } catch (e) { /* zostaje pusta baza */ }
}
function saveDb() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { } }
function fixGame(g) {
  if (!g || !Array.isArray(g.given) || g.given.length !== 81) return null;
  const num = a => Array.from({ length: 81 }, (_, i) => { const v = +(a && a[i]) || 0; return v >= 0 && v <= 9 ? v : 0; });
  return {
    id: String(g.id || newId()), name: String(g.name || 'Sudoku'),
    created: +g.created || Date.now(), updated: +g.updated || Date.now(),
    given: num(g.given), user: num(g.user),
    notes: Array.from({ length: 81 }, (_, i) => Array.isArray(g.notes && g.notes[i]) ? g.notes[i].filter(d => d >= 1 && d <= 9) : []),
    colors: (g.colors && typeof g.colors === 'object') ? Object.fromEntries(Object.entries(g.colors).filter(([k, v]) => /^\d+-\d$/.test(k) && CNAME[v])) : {},
    done: !!g.done
  };
}
function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function newGame(given, name) {
  const g = fixGame({ id: newId(), name: name || defaultName(), given, created: Date.now(), updated: Date.now() });
  db.games.unshift(g); saveDb(); return g;
}
function defaultName() {
  const d = new Date();
  return 'Sudoku ' + d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' });
}
const givenStr = g => g.given.join('');
const val = (g, i) => g.given[i] || g.user[i];
const filled = g => { let n = 0; for (let i = 0; i < 81; i++) if (val(g, i)) n++; return n; };

/* ---------- Łamigłówka: konflikty i liczba rozwiązań (bez pokazywania wyniku) ---------- */
function conflicts(get) {
  const bad = new Set();
  for (let i = 0; i < 81; i++) { const v = get(i); if (!v) continue; for (const j of PEERS[i]) if (j > i && get(j) === v) { bad.add(i); bad.add(j); } }
  return bad;
}
function countSolutions(grid, limit = 2) {
  const b = grid.slice(); let found = 0, nodes = 0;
  function go() {
    if (++nodes > 200000) throw 0;
    let best = -1, bm = 0, bc = 10;
    for (let i = 0; i < 81; i++) if (!b[i]) {
      let m = 0x3FE; for (const p of PEERS[i]) m &= ~(1 << b[p]);
      let n = 0; for (let x = m; x; x &= x - 1) n++;
      if (n < bc) { bc = n; best = i; bm = m; if (n <= 1) break; }
    }
    if (best < 0) { found++; return found >= limit; }
    for (let d = 1; d <= 9; d++) if (bm & (1 << d)) { b[best] = d; if (go()) return true; }
    b[best] = 0; return false;
  }
  try { go(); } catch (e) { return -1; }
  return found;
}
// Sprawdza łamigłówkę. Zwraca {error} albo {warn} albo {}.
function checkPuzzle(given) {
  const n = given.filter(Boolean).length;
  if (conflicts(i => given[i]).size) return { error: 'Ta sama cyfra powtarza się w wierszu, kolumnie lub kwadracie.' };
  if (!n) return { error: 'Siatka jest pusta. Wpisz cyfry łamigłówki.' };
  if (n < 17) return { warn: `Za mało cyfr (${n}). Poprawne sudoku ma co najmniej 17, więc ta łamigłówka może mieć wiele rozwiązań.` };
  const s = countSolutions(given);
  if (s === 0) return { error: 'Ta łamigłówka nie ma rozwiązania. Sprawdź, czy cyfry są wpisane dobrze.' };
  if (s >= 2) return { warn: 'Ta łamigłówka ma więcej niż jedno rozwiązanie. Możesz w nią grać, ale logika może nie wystarczyć.' };
  return {};
}

// Kod: 81 znaków z cyfr, kropek lub zer. Przyjmuje też link z #g= i siatkę z kreskami.
function parseCode(text) {
  const t = String(text || '');
  const m = t.match(/[#&?]g=([0-9.]{81})/);
  let name = '';
  const nm = t.match(/[#&?]n=([^&\s]+)/);
  if (nm) { try { name = decodeURIComponent(nm[1].replace(/\+/g, ' ')); } catch (e) { } }
  let s = m ? m[1] : t.replace(/[^0-9.]/g, '');
  if (s.length !== 81) return { error: s.length ? `Kod ma ${s.length} cyfr zamiast 81.` : 'Wklej kod gry.' };
  return { given: [...s].map(c => c === '.' ? 0 : +c), name: name.slice(0, 60) };
}
function shareLink(g) {
  const base = location.origin + location.pathname;
  return `${base}#g=${givenStr(g)}&n=${encodeURIComponent(g.name)}`;
}

/* ---------- Widoki i nawigacja ---------- */
const views = ['list', 'new', 'game', 'settings'];
function show(v) { views.forEach(x => { $('#v-' + x).hidden = x !== v; }); window.scrollTo(0, 0); }
// Własne wpisy historii mają stan {app:1}, więc przycisk Wstecz w Androidzie wraca do listy, a nie wychodzi z aplikacji.
function go(hash) { history.pushState({ app: 1 }, '', location.pathname + hash); route(); }
function replaceTo(hash, keep = true) { history.replaceState(keep ? { app: 1 } : null, '', location.pathname + hash); route(); }
function back() { if (history.state && history.state.app) history.back(); else replaceTo('', false); }
document.querySelectorAll('[data-back]').forEach(b => b.onclick = back);

function route() {
  const h = location.hash.slice(1);
  if (h.startsWith('g=')) return importFromHash('#' + h);
  if (h.startsWith('gra-')) { const g = db.games.find(x => x.id === h.slice(4)); if (g) return openGame(g); return replaceTo('', false); }
  if (h === 'nowa') { resetNew(); return show('new'); }
  if (h === 'ustawienia') { renderSettings(); return show('settings'); }
  closeGame(); renderList(); show('list');
}
function importFromHash(h) {
  const p = parseCode(h);
  if (p.error) { replaceTo('', false); return; }
  const code = p.given.join('');
  let g = db.games.find(x => givenStr(x) === code);
  if (!g) g = newGame(p.given, p.name || defaultName());
  replaceTo('#gra-' + g.id, false);
}
window.addEventListener('popstate', route);
window.addEventListener('hashchange', route);

/* ---------- Lista gier ---------- */
function ago(t) {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'przed chwilą';
  if (s < 3600) return `${Math.round(s / 60)} min temu`;
  if (s < 86400) return `${Math.round(s / 3600)} godz. temu`;
  const d = Math.round(s / 86400);
  if (d === 1) return 'wczoraj';
  if (d < 7) return `${d} dni temu`;
  return new Date(t).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' });
}
function mini(g) {
  return '<div class="mini" aria-hidden="true">' + Array.from({ length: 81 }, (_, i) => `<i class="${g.given[i] ? 'g' : g.user[i] ? 'u' : ''}"></i>`).join('') + '</div>';
}
function card(g) {
  const f = filled(g), pct = Math.round(f / 81 * 100);
  return `<button class="card" data-id="${esc(g.id)}">${mini(g)}<span class="t"><b>${esc(g.name)}</b><span class="meta">${g.done ? 'Ukończone' : f + ' z 81'} · ${ago(g.updated)}</span>${g.done ? '' : `<span class="bar"><i style="width:${pct}%"></i></span>`}</span></button>`;
}
function renderList() {
  const open = db.games.filter(g => !g.done).sort((a, b) => b.updated - a.updated);
  const done = db.games.filter(g => g.done).sort((a, b) => b.updated - a.updated);
  $('#listOpen').innerHTML = open.map(card).join('');
  $('#listDone').innerHTML = done.map(card).join('');
  $('#emptyOpen').hidden = open.length > 0;
  $('#hDone').hidden = $('#listDone').hidden = !done.length;
}
['#listOpen', '#listDone'].forEach(s => $(s).addEventListener('click', e => { const c = e.target.closest('.card'); if (c) go('#gra-' + c.dataset.id); }));
$('#toNew').onclick = () => go('#nowa');
$('#toSettings').onclick = () => go('#ustawienia');

/* ---------- Nowa gra ---------- */
let pending = null;
function resetNew() { $('#code').value = ''; $('#newName').value = ''; $('#codeErr').textContent = ''; $('#createAnyway').hidden = true; pending = null; }
$('#code').addEventListener('input', () => { $('#codeErr').textContent = ''; $('#createAnyway').hidden = true; pending = null; });
$('#createCode').onclick = () => {
  const p = parseCode($('#code').value);
  if (p.error) { $('#codeErr').textContent = p.error; return; }
  const name = $('#newName').value.trim() || p.name || defaultName();
  const code = p.given.join('');
  const ex = db.games.find(x => givenStr(x) === code);
  if (ex) { $('#codeErr').textContent = `Ta gra już jest na liście: „${ex.name}”.`; return; }
  const c = checkPuzzle(p.given);
  if (c.error) { $('#codeErr').textContent = c.error; return; }
  if (c.warn) { $('#codeErr').textContent = c.warn; $('#createAnyway').hidden = false; pending = { given: p.given, name }; return; }
  const g = newGame(p.given, name);
  replaceTo('#gra-' + g.id);
};
$('#createAnyway').onclick = () => {
  if (!pending) return;
  const g = newGame(pending.given, pending.name);
  replaceTo('#gra-' + g.id);
};
$('#createManual').onclick = () => {
  const g = newGame(Array(81).fill(0), $('#newName').value.trim() || defaultName());
  replaceTo('#gra-' + g.id); setEdit(true);
};

/* ---------- Gra ---------- */
const grid = $('#grid'), pad = $('#pad'), msg = $('#msg');
grid.innerHTML = Array.from({ length: 81 }, (_, i) => `<div class="c" data-i="${i}"></div>`).join('');
const cells = [...grid.children];
pad.innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button data-d="${d}" aria-label="Cyfra ${d}">${d}</button>`).join('');

let cur = null, sel = -1, mode = 'digit', activeColor = 'A1', editMode = false, hist = [];
const say = (t, cls) => { msg.textContent = t || ''; msg.className = cls || ''; };
const ck = (i, d) => i + '-' + d;
const hasNote = (i, d) => cur.notes[i].includes(d);
const delNote = (i, d) => { cur.notes[i] = cur.notes[i].filter(x => x !== d); };

function openGame(g) {
  if (cur !== g) { cur = g; sel = -1; hist = []; editMode = false; setMode('digit', true); }
  $('#gName').textContent = g.name;
  $('#editBar').hidden = !editMode;
  show('game'); render();
  if (!editMode) say(g.done ? 'Ta gra jest ukończona.' : '');
}
function closeGame() { cur = null; }

function prune() {
  for (const k in cur.colors) { const [i, d] = k.split('-').map(Number); if (val(cur, i) || !hasNote(i, d)) delete cur.colors[k]; }
}
function snapshot() {
  hist.push(JSON.stringify({ given: cur.given, user: cur.user, notes: cur.notes, colors: cur.colors, done: cur.done }));
  if (hist.length > 400) hist.shift();
}
function commit() {
  prune(); cur.updated = Date.now();
  const bad = conflicts(i => val(cur, i));
  const wasDone = cur.done;
  cur.done = !editMode && filled(cur) === 81 && !bad.size;
  // przenieś ostatnio graną grę na początek
  const k = db.games.indexOf(cur); if (k > 0) { db.games.splice(k, 1); db.games.unshift(cur); }
  saveDb(); render();
  if (cur.done && !wasDone) say('Brawo! Sudoku rozwiązane.', 'win');
}

function render() {
  if (!cur) return;
  const bad = conflicts(i => val(cur, i)), sv = sel >= 0 ? val(cur, sel) : 0;
  cells.forEach((el, i) => {
    const v = val(cur, i);
    let cls = 'c' + (C(i) % 3 === 2 && C(i) < 8 ? ' c3' : '') + (R(i) % 3 === 2 && R(i) < 8 ? ' r3' : '');
    if (cur.given[i]) cls += ' g'; else if (cur.user[i]) cls += ' u';
    if (sv && v === sv && i !== sel) cls += ' same';
    if (i === sel) cls += ' sel';
    if (bad.has(i)) cls += ' bad';
    if (editMode) cls += ' edit';
    el.className = cls;
    const notes = cur.notes[i];
    if (v) el.textContent = v;
    else if (!editMode && notes.length) {
      el.innerHTML = '<div class="n" aria-hidden="true">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => {
        if (!notes.includes(d)) return '<span></span>';
        const c = cur.colors[ck(i, d)];
        return `<span${c ? ` class="k ${c}"` : ''}>${d}</span>`;
      }).join('') + '</div>';
    } else el.textContent = '';
    const nl = notes.slice().sort().map(d => cur.colors[ck(i, d)] ? `${d} (${CNAME[cur.colors[ck(i, d)]]})` : d).join(' ');
    el.setAttribute('aria-label', `Wiersz ${R(i) + 1}, kolumna ${C(i) + 1}${v ? ', ' + v : notes.length ? ', notatki: ' + nl : ''}`);
  });
  const cnt = Array(10).fill(0); for (let i = 0; i < 81; i++) cnt[val(cur, i)]++;
  pad.querySelectorAll('button').forEach(b => b.classList.toggle('done', cnt[+b.dataset.d] >= 9));
  if (bad.size && !editMode) say('Ta sama cyfra powtarza się w wierszu, kolumnie lub kwadracie.', 'err');
  else if (msg.className === 'err' && !bad.size) say('');
}

function put(d) {
  if (!cur) return;
  if (sel < 0) { say('Najpierw wybierz pole.'); return; }
  if (editMode) { snapshot(); cur.given[sel] = cur.given[sel] === d ? 0 : d; cur.user[sel] = 0; cur.notes[sel] = []; commit(); return; }
  if (cur.given[sel]) return;
  if (mode === 'color') {
    if (!d) return;
    if (cur.user[sel] || !hasNote(sel, d)) { say(`W tym polu nie ma notatki ${d}.`); return; }
    snapshot(); const k = ck(sel, d);
    if (cur.colors[k] === activeColor) delete cur.colors[k]; else cur.colors[k] = activeColor;
    commit(); return;
  }
  snapshot();
  if (mode === 'notes' && d) {
    cur.user[sel] = 0;
    if (hasNote(sel, d)) delNote(sel, d); else cur.notes[sel] = [...cur.notes[sel], d].sort();
  } else {
    cur.user[sel] = cur.user[sel] === d ? 0 : d;
    if (d && cur.user[sel]) { cur.notes[sel] = []; for (const j of PEERS[sel]) delNote(j, d); }
  }
  commit();
}

function setMode(m, quiet) {
  mode = (mode === m && !quiet) ? 'digit' : m;
  $('#notes').setAttribute('aria-pressed', mode === 'notes');
  $('#colors').setAttribute('aria-pressed', mode === 'color');
  $('#colorBar').hidden = mode !== 'color';
  if (quiet) return;
  say(mode === 'notes' ? 'Notatki: cyfra dopisuje lub zdejmuje małą cyferkę.'
    : mode === 'color' ? `Kolory (${CNAME[activeColor]}): cyfra koloruje tę notatkę w polu.`
    : 'Wpisywanie cyfr.');
}
function setColor(c) {
  activeColor = c;
  document.querySelectorAll('.swb').forEach(b => b.setAttribute('aria-pressed', b.dataset.col === c));
  say(`Aktywny kolor: ${CNAME[c]}.`);
}
function setEdit(on) {
  if (!cur) return;
  if (!on) {
    const c = checkPuzzle(cur.given);
    if (c.error) { say(c.error, 'err'); return; }
    editMode = false; $('#editBar').hidden = true; commit();
    say(c.warn || 'Gotowe. Powodzenia!', c.warn ? 'err' : '');
    return;
  }
  editMode = true; setMode('digit', true); $('#editBar').hidden = false; render();
  say('Wybierz pole i stuknij cyfrę. Ponowne stuknięcie tej samej cyfry czyści pole.');
}

grid.addEventListener('click', e => { const el = e.target.closest('.c'); if (!el) return; sel = +el.dataset.i; render(); });
pad.addEventListener('click', e => { const b = e.target.closest('button'); if (b) put(+b.dataset.d); });
$('#erase').onclick = () => {
  if (!cur || sel < 0) return;
  if (editMode) { snapshot(); cur.given[sel] = 0; commit(); return; }
  if (cur.given[sel] || (!cur.user[sel] && !cur.notes[sel].length)) return;
  snapshot(); cur.user[sel] = 0; cur.notes[sel] = []; commit();
};
$('#undo').onclick = () => {
  const h = hist.pop(); if (!h) { say('Nie ma czego cofnąć.'); return; }
  const d = JSON.parse(h); Object.assign(cur, d); cur.updated = Date.now(); saveDb(); render(); say('');
};
$('#notes').onclick = () => setMode('notes');
$('#colors').onclick = () => setMode('color');
document.querySelectorAll('.swb').forEach(b => b.onclick = () => setColor(b.dataset.col));
setColor('A1'); say('');
$('#swap').onclick = () => {
  const p = activeColor[0], a = p + '1', b = p + '2';
  const keys = Object.keys(cur.colors).filter(k => cur.colors[k] === a || cur.colors[k] === b);
  if (!keys.length) { say(`W parze ${p} nie ma jeszcze kolorów.`); return; }
  snapshot(); for (const k of keys) cur.colors[k] = cur.colors[k] === a ? b : a; commit();
  say(`Zamienione: ${CNAME[a]} ↔ ${CNAME[b]}.`);
};
$('#clearCol').onclick = () => {
  if (!Object.keys(cur.colors).length) { say('Nie ma żadnych kolorów.'); return; }
  snapshot(); cur.colors = {}; commit(); say('Kolory wyczyszczone. Cyfry i notatki zostały.');
};
$('#editDone').onclick = () => setEdit(false);
document.addEventListener('keydown', e => {
  if ($('#v-game').hidden || $('#dlg').open || e.target.closest('input,textarea')) return;
  const mv = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -9, ArrowDown: 9 }[e.key];
  if (mv) { e.preventDefault(); sel = sel < 0 ? 0 : Math.min(80, Math.max(0, sel + mv)); render(); return; }
  if (/^[1-9]$/.test(e.key)) put(+e.key);
  else if (e.key === 'Backspace' || e.key === 'Delete') $('#erase').click();
  else if (e.key === 'n' || e.key === 'N') setMode('notes');
  else if (e.key === 'k' || e.key === 'K') setMode('color');
  else if ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('#undo').click(); }
});

/* ---------- Okna: menu gry, nazwa, usuwanie ---------- */
const dlg = $('#dlg');
function dialog(title, bodyHtml, buttons) {
  $('#dlgTitle').textContent = title;
  $('#dlgBody').innerHTML = bodyHtml;
  $('#dlgBtns').innerHTML = '';
  (buttons || []).forEach(b => {
    const el = document.createElement('button');
    el.className = 'btn' + (b.cls ? ' ' + b.cls : ''); el.textContent = b.text; el.value = b.value || '';
    el.type = b.submit ? 'submit' : 'button';
    el.onclick = ev => { if (b.onClick && b.onClick(ev) === false) return; dlg.close(); };
    $('#dlgBtns').appendChild(el);
  });
  dlg.showModal();
}
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
$('#dlgForm').addEventListener('submit', e => e.preventDefault());

$('#gMenu').onclick = () => {
  if (!cur) return;
  const items = [
    ['share', 'Wyślij link do tej gry'],
    ['rename', 'Zmień nazwę'],
    ['edit', editMode ? 'Zakończ poprawianie' : 'Popraw cyfry łamigłówki'],
    ['restart', 'Zacznij od nowa'],
    ['delete', 'Usuń grę', 'danger']
  ];
  dialog(cur.name, '<div class="menu">' + items.map(([a, t, c]) => `<button type="button" data-a="${a}" class="${c || ''}">${t}</button>`).join('') + '</div>', [{ text: 'Zamknij' }]);
  $('#dlgBody .menu').onclick = e => { const b = e.target.closest('button'); if (!b) return; dlg.close(); menuAction(b.dataset.a); };
};
async function menuAction(a) {
  if (a === 'share') {
    const url = shareLink(cur);
    const text = `Sudoku „${cur.name}”`;
    try { if (navigator.share) { await navigator.share({ title: text, text, url }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); say('Link skopiowany. Wklej go np. na WhatsAppie.'); }
    catch (e) { dialog('Link do gry', `<p>Skopiuj ten link:</p><textarea rows="4" readonly>${esc(url)}</textarea>`, [{ text: 'Zamknij' }]); }
  } else if (a === 'rename') {
    dialog('Zmień nazwę', `<input type="text" id="renameIn" maxlength="60" value="${esc(cur.name)}">`, [
      { text: 'Anuluj' },
      { text: 'Zapisz', cls: 'main', submit: true, onClick: () => { const v = $('#renameIn').value.trim(); if (v) { cur.name = v; saveDb(); $('#gName').textContent = v; } } }
    ]);
    setTimeout(() => $('#renameIn').select(), 50);
  } else if (a === 'edit') {
    setEdit(!editMode);
  } else if (a === 'restart') {
    dialog('Zacząć od nowa?', '<p>Twoje cyfry, notatki i kolory znikną. Cyfry łamigłówki zostaną. Można to cofnąć przyciskiem „Cofnij”, dopóki nie wyjdziesz z gry.</p>', [
      { text: 'Anuluj' },
      { text: 'Zacznij od nowa', cls: 'main', onClick: () => { snapshot(); cur.user = Array(81).fill(0); cur.notes = cur.notes.map(() => []); cur.colors = {}; commit(); say('Zaczynasz od nowa.'); } }
    ]);
  } else if (a === 'delete') {
    dialog('Usunąć grę?', `<p>„${esc(cur.name)}” zniknie z listy. Tego nie da się cofnąć.</p>`, [
      { text: 'Anuluj' },
      { text: 'Usuń', cls: 'danger', onClick: () => { db.games = db.games.filter(g => g !== cur); saveDb(); cur = null; back(); } }
    ]);
  }
}

/* ---------- Ustawienia: kopia zapasowa, co nowego ---------- */
function renderSettings() {
  $('#ver').textContent = `Sudoku ${VERSION}`;
  $('#changes').innerHTML = CHANGES.map(c => `<div class="chg"><h3>${esc(c.v)} · ${esc(c.date)}</h3><ul>${c.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('');
  $('#backupMsg').textContent = `Gier w telefonie: ${db.games.length}.`;
}
$('#backupSave').onclick = () => {
  const blob = new Blob([JSON.stringify({ app: 'sudoku', version: VERSION, saved: new Date().toISOString(), games: db.games }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  const d = new Date(), p = n => String(n).padStart(2, '0');
  a.href = URL.createObjectURL(blob); a.download = `sudoku-kopia-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  $('#backupMsg').textContent = 'Kopia zapisana w pobranych plikach.';
};
$('#backupLoad').onclick = () => $('#backupFile').click();
$('#backupFile').onchange = async () => {
  const f = $('#backupFile').files[0]; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    const games = (d && Array.isArray(d.games) ? d.games : []).map(fixGame).filter(Boolean);
    if (!games.length) throw 0;
    let added = 0, updated = 0;
    for (const g of games) {
      let k = db.games.findIndex(x => x.id === g.id);
      // nietknięta gra z tą samą łamigłówką (np. startowa) zostaje zastąpiona kopią
      if (k < 0) k = db.games.findIndex(x => givenStr(x) === givenStr(g) && !x.user.some(Boolean) && !x.notes.some(n => n.length));
      if (k >= 0 && db.games[k].id !== g.id) { db.games[k] = g; updated++; }
      else if (k < 0) { db.games.push(g); added++; } else if (g.updated > db.games[k].updated) { db.games[k] = g; updated++; }
    }
    saveDb(); $('#backupMsg').textContent = `Wczytano: ${added} nowych, ${updated} zaktualizowanych gier.`;
  } catch (e) { $('#backupMsg').textContent = 'To nie jest plik kopii z tej aplikacji.'; }
  $('#backupFile').value = '';
};

function whatsNew() {
  if (db.seen === VERSION) return;
  const first = !db.seen;
  const c = CHANGES[0];
  db.seen = VERSION; saveDb();
  dialog(first ? 'Witaj w Sudoku' : `Nowa wersja ${c.v}`,
    (first ? '<p>Na start dodałem dwie gry. Nowe dodasz przyciskiem „Nowa gra” albo otwierając link do gry.</p>' : '<p>Co się zmieniło:</p>') +
    `<div class="chg"><ul>${c.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`, [{ text: 'OK', cls: 'main' }]);
}

/* ---------- Start ---------- */
loadDb();
if (!db.games.length && !db.seen) { STARTERS.slice().reverse().forEach(s => newGame([...s.given].map(Number), s.name)); }
route();
whatsNew();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
