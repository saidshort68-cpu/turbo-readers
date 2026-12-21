const $ = s => document.querySelector(s);
const app = $('#app'), fx = $('#fx');
const today = () => new Date().toLocaleDateString('sv');
const shuffle = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);

/* ---------- Données de l'enfant : séparées du programme, gardées et converties à chaque nouvelle version ---------- */
const APP_VERSION = '1.4';
const SCHEMA = 3;                              // format des données ; augmente seulement si ce format change
const NATIVE = window.AndroidBridge, KEY = window.BRIDGE_KEY || '';
// La version d'essai (bêta) garde ses données à part : elle ne touche jamais la vraie progression.
const BETA = /beta/i.test(location.pathname), STORE = BETA ? 'turbo-beta' : 'turbo';
if (BETA) document.body.classList.add('beta');
const fresh = () => ({ done:{}, day:0, step:null, spent:0, srs:{}, notes:[], tally:null, stars:0, time:'17:30', levels:{}, hist:{}, school:{}, parts:{}, theme:'auto' });
// Une étape par changement de format. Une nouvelle version ajoute une étape, elle n'efface jamais rien.
const MIGRATIONS = {
  1: s => { s.levels ||= {}; s.hist ||= {}; s.school ||= {}; s.parts ||= {}; delete s.replay; delete s.englishOnly; },
  // Version 1.2 : les étapes ont un nom, et tout ce qui a déjà été vu entre dans la révision espacée.
  2: s => { s.step = null; s.spent = 0; seedCards(s); }
};
function migrate(s) {
  s = s && typeof s === 'object' ? s : {};
  s.schema ||= 1;
  while (s.schema < SCHEMA) { MIGRATIONS[s.schema]?.(s); s.schema++; }
  return Object.assign(fresh(), s);
}
// Deux copies : celle du navigateur et, sur la tablette, un fichier à part. On garde la plus récente.
function readSaved() {
  const copies = [() => localStorage.getItem(STORE), () => NATIVE?.loadState(KEY)].map(f => { try { return JSON.parse(f() || 'null'); } catch { return null; } }).filter(Boolean);
  return copies.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0];
}
let state = migrate(readSaved());
function save() {
  state.savedAt = Date.now(); state.version = APP_VERSION;
  const text = JSON.stringify(state);
  try { localStorage.setItem(STORE, text); } catch {}
  try { NATIVE?.saveState(KEY, text); } catch {}
}
save();

/* ---------- Mode nuit : suit l'appareil, ou le choix fait avec le bouton 🌙 / ☀️ ---------- */
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const isNight = () => state.theme === 'dark' || (state.theme !== 'light' && darkQuery.matches);
const nightButton = Object.assign(document.createElement('button'), { id:'night' });
function applyTheme() {
  const night = isNight();
  document.body.classList.toggle('night', night);
  nightButton.textContent = night ? '☀️' : '🌙';
  nightButton.setAttribute('aria-label', night ? 'Day mode' : 'Night mode');
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', night ? '#0f172a' : '#2563eb');
}
nightButton.onclick = () => { state.theme = isNight() ? 'light' : 'dark'; save(); applyTheme(); };
darkQuery.addEventListener?.('change', applyTheme);
document.body.append(nightButton);
applyTheme();

/* ---------- Voix ---------- */
let voice, timers = [];
const NICE = [/premium/i, /enhanced|optimis|amélior/i, /google us english/i, /google uk english female/i, /^samantha/i, /^daniel/i, /^karen/i];
const TTS = window.AndroidTTS;
const englishVoices = () => TTS ? JSON.parse(TTS.voices() || '[]').map(name => ({ name, lang:'en' })) : speechSynthesis.getVoices().filter(x => /^en[-_]/i.test(x.lang));
const pickVoice = () => {
  const v = englishVoices();
  voice = v.find(x => x.name === state.voice) || NICE.map(r => v.find(x => r.test(x.name))).find(Boolean) || v[0];
};
if (TTS) { window.__ttsReady = pickVoice; pickVoice(); }
else if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
let speakTimer, ttsId = 0, lastSaid = ''; // lastSaid : le dernier mot ou la dernière phrase entendus, pour l'aide en français
const ttsDone = {};
window.__ttsDone = id => { const f = ttsDone[id]; delete ttsDone[id]; f?.(); };
function say(text, rate = .8, onEnd) {
  if (text !== instr) lastSaid = text;
  if (frOn) return later(() => say(text, rate, onEnd), 500); // la voix anglaise attend la fin de l'aide en français
  if (TTS) {
    clearTimeout(speakTimer); TTS.stop();
    speakTimer = setTimeout(() => { const id = ++ttsId; if (onEnd) ttsDone[id] = onEnd; TTS.speak(text, rate * (state.speed || 1), voice?.name || '', id); }, 90);
    return;
  }
  if (!('speechSynthesis' in window)) return;
  clearTimeout(speakTimer); speechSynthesis.cancel();
  // Petit délai : sans lui, le navigateur avale parfois le début du mot.
  speakTimer = setTimeout(() => {
    const u = new SpeechSynthesisUtterance(/[.?!]$/.test(text) ? text : text + '.');
    u.lang = voice ? voice.lang : 'en-US'; if (voice) u.voice = voice;
    u.rate = rate * (state.speed || 1); if (onEnd) u.onend = onEnd; speechSynthesis.speak(u);
  }, 90);
}
const later = (fn, ms) => timers.push(setTimeout(fn, ms));
const stopTimers = () => { timers.forEach(clearTimeout); timers = []; clearTimeout(speakTimer); if (TTS) TTS.stop(); else if ('speechSynthesis' in window) speechSynthesis.cancel(); };

/* Sons enregistrés par le parent (IndexedDB) */
const db = new Promise(res => {
  const r = indexedDB.open(STORE, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('rec');
  r.onsuccess = () => res(r.result); r.onerror = () => res(null);
});
async function rec(mode, fn) {
  const d = await db; if (!d) return;
  return new Promise(res => { const q = fn(d.transaction('rec', mode).objectStore('rec')); q.onsuccess = () => res(q.result); q.onerror = () => res(); });
}
async function playSound(g) {
  const blob = await rec('readonly', s => s.get(g));
  if (blob) { new Audio(URL.createObjectURL(blob)).play(); return; }
  say(SOUNDS[g][0], .6);
}

/* ---------- Effets ---------- */
let audioCtx;
function beep(ok) {
  if (!ok) slipped = true;
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    (ok ? [660, 880] : [200]).forEach((f, i) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime + i * .12;
      o.frequency.value = f; g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + .2);
      o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + .2);
    });
  } catch {}
}
function confetti(n = 24) {
  for (let i = 0; i < n; i++) {
    const s = document.createElement('span'); s.className = 'confetti';
    s.textContent = ['⭐','🎉','⚽','🏁','🏆','🚗'][i % 6];
    s.style.left = Math.random() * 100 + '%'; s.style.animationDelay = Math.random() * .6 + 's';
    fx.append(s); setTimeout(() => s.remove(), 2600);
  }
}
/* ---------- Niveaux : 20 réponses ; 16 justes du premier coup = niveau supérieur ---------- */
const MAX = 4, WINDOW = 20, UP = 16, DOWN = 9;
let slipped = false;
const area = () => STEPS[state.step]?.part || 'r';
const AREAS = { r:'📚 Reading', e:'🌍 English' };
const lvl = a => (state.levels || {})[a || area()] || 1;
function score(ok) {
  const a = area();
  state.levels ||= {}; state.hist ||= {};
  const h = state.hist[a] ||= [];
  h.push(ok ? 1 : 0); if (h.length > WINDOW) h.shift();
  if (h.length < WINDOW) return;
  const good = h.reduce((x, y) => x + y, 0);
  if (good >= UP && lvl(a) < MAX) { state.levels[a] = lvl(a) + 1; state.hist[a] = []; levelUp(a); }
  else if (good <= DOWN && lvl(a) > 1) { state.levels[a] = lvl(a) - 1; state.hist[a] = []; }
}
function levelUp(a) {
  const g = document.createElement('div'); g.className = 'goal';
  g.innerHTML = `LEVEL UP!<br>${AREAS[a]}<br>⭐ Level ${lvl(a)}`;
  fx.append(g); confetti(40); setTimeout(() => g.remove(), 2500);
}
function reward(quiz = true) {
  if (quiz && running) score(!slipped);
  if (quiz) tally(!slipped);
  slipped = false;
  state.stars++; save(); beep(true);
  if (state.stars % 8) return;
  const g = document.createElement('div'); g.className = 'goal';
  g.innerHTML = 'GOAL!<span class="net">🥅</span><span class="ball">⚽</span>';
  fx.append(g); confetti(); setTimeout(() => g.remove(), 1700);
}
/* ---------- Séances notées : les exercices s'enchaînent tout seuls jusqu'à la note sur 20 ----------
   Une réponse juste du premier coup compte ; une réponse trouvée après une erreur, ou avec la traduction, ne compte pas. */
let FS = null; // séance libre en cours (hors programme du jour)
function tally(ok) {
  const s = FS || (running ? state.tally : null); if (!s) return;
  s.n++; if (ok) s.ok++;
}
const mark20 = s => Math.round(s.ok / s.n * 20);
function saveMark(s) {
  if (!s?.n) return;
  const all = state.notes ||= []; all.push({ k:s.k || '', t:s.t, date:today(), ok:s.ok, n:s.n });
  // On garde les 200 dernières ; les séances libres les plus anciennes partent en premier.
  if (all.length > 200) all.splice(Math.max(0, all.findIndex(x => !x.k)), 1);
  save();
}
const lastMark = k => (state.notes || []).filter(x => x.k === k).pop();
const cheer = m => m >= 18 ? 'Superstar! 🌟' : m >= 14 ? 'Great work! 💪' : m >= 10 ? 'Good job! Keep going! 👍' : 'Good try! Let\'s play again soon. 🌱';
const markCard = s => s?.n ? `<div class="mark"><b>${mark20(s)}</b><span>/ 20</span></div><p>${cheer(mark20(s))}</p><p class="count">✅ ${s.ok} / ${s.n}</p>` : '';
const sayMark = s => s?.n ? `You got ${mark20(s)} out of 20! ${speakable(cheer(mark20(s)))}` : 'Well done!';
// next(i) affiche l'exercice i ; out() revient à la liste.
function startFree(t, total, next, out) {
  FS = { t, ok:0, n:0, i:0, total, next, out, again:() => startFree(t, total, next, out) };
  next(0);
}
const freeCount = () => FS?.total ? `<p class="count">${FS.i + 1} / ${FS.total}</p>` : '';
function freeNext(ms) {
  const s = FS;
  later(() => { if (s !== FS || !s) return; s.i++; s.i < s.total ? s.next(s.i) : endFree(); }, ms);
}
function endFree() {
  const s = FS; stopTimers(); running = false; Q = null; FS = null; saveMark(s);
  app.innerHTML = `<h1>Finished! 🏁</h1><div class="card center"><h2>${s.t}</h2>${markCard(s) || '<div class="huge">🏆</div>'}${s.extra || ''}
  <div class="row"><button class="blue" id="again">🔁 Play again</button><button class="big" id="ok">Finish ✔</button></div></div>`;
  $('#again').onclick = s.again; $('#ok').onclick = s.out;
  confetti(40); later(() => say(sayMark(s), .85), 400); scrollTo(0, 0);
}

const mascot = () => `<svg class="mascot" viewBox="0 0 220 130" role="img" aria-label="Zoom the race car">
<path d="M14 92q-4-30 30-34l24-30q8-9 22-9h42q18 0 28 16l14 24q34 4 34 30v8H14z" fill="#ef4444" stroke="#991b1b" stroke-width="4"/>
<path d="M76 36q4-5 12-5h18v28H58zM118 31h14q10 0 16 9l11 19h-41z" fill="#e0f2fe"/>
<circle cx="90" cy="47" r="7"/><circle cx="134" cy="47" r="7"/><circle cx="92" cy="45" r="2" fill="#fff"/><circle cx="136" cy="45" r="2" fill="#fff"/>
<path d="M92 76q18 16 38 0" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>
<text x="40" y="84" font-size="26" fill="#facc15">★</text>
${[52,166].map(x => `<g class="spin"><circle cx="${x}" cy="100" r="22" fill="#1e293b"/><circle cx="${x}" cy="100" r="10" fill="#cbd5e1"/><path d="M${x-10} 100h20M${x} 90v20" stroke="#475569" stroke-width="3"/></g>`).join('')}</svg>`;

/* ---------- Accueil : un seul gros bouton, la voiture dit quoi faire ---------- */
const nextDay = () => { const i = PROGRAM.findIndex((_, d) => !state.done[d]); return i < 0 ? 20 : i; };
let greeted = false;
function home() {
  stopTimers(); running = false; Q = null; FS = null;
  const n = nextDay(), all = Object.keys(state.done).length === 21;
  const playedToday = Object.values(state.done).includes(today());
  const msg = all ? 'You are a champion! 🏆' : playedToday ? 'Great job today! See you tomorrow.' : `Day ${n + 1} is ready!`;
  app.innerHTML = `<h1>Turbo Readers</h1>${mascot()}
  <div class="card center hero"><h2>${msg}</h2>
  <div class="row">${playedToday || all ? '<button class="big" id="know2">🧠 What I know</button>' : `<button class="big go" id="go">▶ Day ${n + 1}</button>`}</div>
  <div class="stats"><span>⭐<b>${state.stars}</b><small>stars</small></span><span>🧠<b>${learned()}</b><small>I know</small></span><span>🏁<b>${Object.keys(state.done).length}/21</b><small>days</small></span></div></div>
  <h2 class="label">🎮 Play</h2>
  <nav class="menu">${[['school','⚽','Reading School'],['know','🧠','I Know'],['abc','🔤','Alphabet'],['teams','🤝','Letter Teams'],['read','📚','Reading'],['book','🖼️','My Words'],['video','🎬','Videos'],['pod','🎧','Podcasts'],['cal','📅','Calendar']].map(([id, e, t]) => `<button id="${id}"><span>${e}</span>${t}</button>`).join('')}</nav>
  <div class="card"><div class="days">${PROGRAM.map((_, d) => `<button data-d="${d}" class="${state.done[d] ? 'done' : d === n ? 'now' : ''}" ${state.done[d] || (d === n && !playedToday) ? '' : 'disabled'}>${state.done[d] ? '🏆' : d + 1}</button>`).join('')}</div></div>
  <div class="row"><button class="small" id="parent">🔒 Espace parent</button></div>`;
  $('#go')?.addEventListener('click', () => dayView(n));
  $('#know2')?.addEventListener('click', knowView);
  if (!greeted) { greeted = true; later(() => say(playedToday || all ? 'Great job today, champion!' : `Hello champion! Day ${n + 1} is ready. Tap the orange button!`, .85), 600); }
  app.querySelectorAll('[data-d]').forEach(b => b.onclick = () => dayView(+b.dataset.d));
  $('#parent').onclick = gate;
  $('#know').onclick = knowView;
  $('#abc').onclick = () => alphabetView();
  $('#school').onclick = schoolView;
  $('#read').onclick = () => readingView(n);
  $('#cal').onclick = () => calendarView(new Date());
  $('#book').onclick = () => pictureBook(n);
  $('#video').onclick = videos;
  $('#pod').onclick = podcasts;
  $('#teams').onclick = () => teamsView();
}

/* ---------- Calendrier : une pastille à la date de chaque séance terminée ---------- */
const iso = d => d.toLocaleDateString('sv');
function calendarView(month) {
  stopTimers(); running = false;
  const y = month.getFullYear(), m = month.getMonth();
  const offset = (new Date(y, m, 1).getDay() + 6) % 7, length = new Date(y, m + 1, 0).getDate();
  const byDate = {};
  Object.entries(state.done).forEach(([d, date]) => (byDate[date] ||= []).push(+d + 1));
  const cells = Array(offset).fill('<span></span>');
  for (let n = 1; n <= length; n++) {
    const key = iso(new Date(y, m, n)), done = byDate[key];
    cells.push(`<span class="date ${done ? 'worked' : ''} ${key === today() ? 'today' : ''}"><small>${n}</small>${done ? `<b>${STICKERS[(done[0] - 1) % STICKERS.length]}</b><em>✔ Day ${done.join(', ')}</em>` : ''}</span>`);
  }
  app.innerHTML = `<div class="row"><button class="small" id="back">🏠</button></div>
  <div class="card"><div class="month"><button class="small" id="prev" aria-label="Previous month">◀</button><h2>${month.toLocaleDateString('en-GB', { month:'long', year:'numeric' })}</h2><button class="small" id="next" aria-label="Next month">▶</button></div>
  <div class="calendar">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x => `<strong>${x}</strong>`).join('')}${cells.join('')}</div></div>`;
  $('#back').onclick = home;
  $('#prev').onclick = () => calendarView(new Date(y, m - 1, 1));
  $('#next').onclick = () => calendarView(new Date(y, m + 1, 1));
}
/* ---------- Vidéos et podcasts : en dehors des 45 minutes, Internet nécessaire ---------- */
function mediaPage(title, rows) {
  stopTimers(); running = false;
  app.innerHTML = `<div class="row"><button class="small" id="back">🏠</button></div><h2>${title}</h2><div id="player"></div>${rows}<p class="center">You need the Internet.</p>`;
  $('#back').onclick = home; scrollTo(0, 0);
}
// Sans "allow-popups" : l'enfant ne peut pas partir vers un autre site depuis le lecteur.
function play(src, outside, cls) {
  if (location.protocol === 'file:') return window.open(outside, '_blank', 'noopener');
  $('#player').innerHTML = `<div class="card"><iframe class="${cls}" src="${src}" title="Player" sandbox="allow-scripts allow-same-origin allow-presentation" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe></div>`;
  scrollTo(0, 0);
}
function videos() {
  mediaPage('🎬 Videos', VIDEOS.map(([name, list]) => `<div class="card"><h2>${name}</h2><div class="videos">${list.map(([id, t, c]) => `<button data-v="${id}"><img src="https://i.ytimg.com/vi/${id}/mqdefault.jpg" alt="">${t}<small>${c}</small></button>`).join('')}</div></div>`).join(''));
  app.querySelectorAll('[data-v]').forEach(b => b.onclick = () => play(`https://www.youtube-nocookie.com/embed/${b.dataset.v}?rel=0&playsinline=1`, 'https://www.youtube.com/watch?v=' + b.dataset.v, 'video'));
}
function podcasts() {
  FS = null;
  mediaPage('🎧 Podcasts', `<div class="card center"><h2>No music · Slow and easy</h2><div class="menu">${EPISODES.map((x, i) => `<button data-e="${i}"><span>${x[1]}</span>${x[0]}</button>`).join('')}</div></div>
  <div class="card center"><h2>More (with music, faster)</h2>${PODCASTS.map(([id, t, d]) => `<div class="row"><button data-p="${id}">🎧 ${t}</button></div><p>${d}</p>`).join('')}</div>`);
  app.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { const e = +b.dataset.e; startFree('🎧 Podcasts', EPISODES.length, i => episode((e + i) % EPISODES.length), podcasts); });
  app.querySelectorAll('[data-p]').forEach(b => b.onclick = () => play('https://embed.podcasts.apple.com/us/podcast/id' + b.dataset.p, 'https://podcasts.apple.com/us/podcast/id' + b.dataset.p, 'podcast'));
}
let turn = 0, frPause = null;
function episode(i) {
  stopTimers(); turn++; running = false; slipped = false;
  const [title, pic, lines, question, good, ...wrong] = EPISODES[i];
  app.innerHTML = `<div class="row"><button class="small" id="back">⬅</button></div>${freeCount()}<div class="card center"><div class="huge">${pic}</div><h2>${title}</h2>
  <div class="row"><button class="big" id="listen">▶ Listen</button><button id="stop">⏸ Stop</button></div>
  ${lines.map((l, n) => `<p class="line" data-n="${n}">${l}</p>`).join('')}</div><div class="card center"><h2>${question}</h2><div class="choices"></div></div>`;
  const rows = [...app.querySelectorAll('.line')]; let at = -1;
  // Une phrase à la fois, surlignée, avec une petite pause pour comprendre.
  const read = (n, mine) => {
    if (mine !== turn) return;
    at = n < lines.length ? n : -1;
    rows.forEach((r, k) => r.classList.toggle('now', k === n));
    if (n >= lines.length) return;
    say(lines[n], .7, () => later(() => read(n + 1, mine), 900));
  };
  const halt = () => { at = -1; turn++; stopTimers(); };
  // Aide en français pendant l'écoute : l'histoire s'arrête, puis reprend à la même phrase.
  frPause = () => {
    if (at < 0 || !document.contains(rows[0])) return null;
    const n = at; halt(); lastSaid = lines[n]; return () => document.contains(rows[0]) && read(n, turn);
  };
  $('#listen').onclick = () => { halt(); read(0, turn); };
  $('#stop').onclick = halt;
  rows.forEach((r, n) => r.onclick = () => { halt(); rows.forEach(x => x.classList.toggle('now', x === r)); say(lines[n], .65); });
  $('#back').onclick = () => { halt(); podcasts(); };
  choices([good, ...wrong], good, o => o, () => { halt(); say('Well done!'); freeNext(1800); });
  if (FS?.i) later(() => $('#listen').click(), 900); // les épisodes suivants démarrent tout seuls
  scrollTo(0, 0);
}
const STICKERS = ['🏎️','⚽','🏆','🚀','🏀','🚂','🥇'];

/* ---------- Séance : lecture puis anglais ----------
   Chaque partie : 🔁 révision du jour → 🌟 nouveautés (Look, Try, Remember) → jeux pour s'entraîner. */
const STEPS = {
  review_r: { min:3, part:'r', icon:'🔁', name:'Review', run:reviewGame, count:true, tell:'Let\'s see what you remember! Old sounds and words come back to make your brain strong.', skip:() => !dueCards('r').length },
  learn_r:  { min:8, part:'r', icon:'🌟', name:'New today', run:learnGame, count:true, tell:'Something new today! First look and listen, then try, then remember.', skip:() => !newItems(dayIndex, 'r').length && !(dayIndex < LESSONS.length && !partsOf(dayIndex).lesson) },
  teams:    { min:3, part:'r', icon:'🤝', name:'Letter Teams', run:teamsGame, tell:'Some letters work as a team. Listen and find them.' },
  blend:    { min:4, part:'r', icon:'🚗', name:'Blending Road', run:blendGame, tell:'Tap the sounds, then blend them into a word.' },
  build:    { min:3, part:'r', icon:'🔧', name:'Word Workshop', run:buildGame, tell:'Listen to the word and build it with the letters.' },
  story:    { min:3, part:'r', icon:'📖', name:'Story Time', run:storyGame, tell:'Read a little story all by yourself.' },
  review_e: { min:3, part:'e', icon:'🔁', name:'Review', run:reviewGame, count:true, tell:'Let\'s see what you remember! Old words come back to make your brain strong.', skip:() => !dueCards('e').length },
  learn_e:  { min:8, part:'e', icon:'🌟', name:'New words', run:learnGame, count:true, tell:'New words today! First look and listen, then try, then remember.', skip:() => !newItems(dayIndex, 'e').length },
  listen:   { min:3, part:'e', icon:'👂', name:'Listen and Find', run:listenGame, tell:'Listen carefully and find the right picture.' },
  sentence: { min:3, part:'e', icon:'🧩', name:'Sentence Builder', run:sentenceGame, tell:'Listen and put the words in the right order.' },
  missing:  { min:3, part:'e', icon:'🔎', name:'Missing Word', run:missingGame, tell:'One word is missing. Can you find it?' },
  spell:    { min:2, part:'e', icon:'✏️', name:'Spelling Race', run:spellGame, tell:'Listen and spell the word.' },
  memory:   { min:2, part:'e', icon:'🃏', name:'Memory Match', run:memoryGame, tell:'Find the pairs: a word and its picture.' },
  move:     { min:2, part:'e', icon:'🤸', name:'Say it and Move', run:moveGame, tell:'Say it, act it out and move!' }
};
const BREAKS = ['Jump 10 times like you scored a goal! 🤸','Drink some water, champion. 💧','Run on the spot and count to 20. 🏃','Stretch up to the sky like a tall tree. 🌳'];
const PAUSE_BEFORE = ['blend', 'sentence', 'memory'];
let running = false, D, dayIndex, round;

setInterval(() => {
  if (!running || document.hidden) return;
  state.spent++; if (state.spent % 5 === 0) save();
  progress();
}, 1000);
// Jours 1 à 10 : la leçon de Reading School tient la place des nouveautés de lecture.
const planFor = (d, part) => part === 'r'
  ? (d < LESSONS.length ? ['review_r', 'learn_r', 'blend'] : ['review_r', 'learn_r', 'teams', 'blend', 'build', 'story'])
  : ['review_e', 'learn_e', 'listen', 'sentence', 'missing', 'spell', 'memory', 'move'];
// La voiture avance : au temps pour les jeux, au nombre d'exercices pour la révision et les nouveautés.
function progress() {
  if (FS) {
    const b = $('.track i'), pct = Q?.steps.length ? Q.i / Q.steps.length * 100 : 0;
    if (b) { b.style.width = pct + '%'; $('.track b').style.left = pct + '%'; }
    return;
  }
  const s = STEPS[state.step]; if (!s || dayIndex === undefined) return;
  const plan = planFor(dayIndex, s.part), pos = plan.indexOf(state.step); if (pos < 0) return;
  const frac = s.count ? (Q && Q.steps.length ? Q.i / Q.steps.length : 0) : Math.min(1, state.spent / (s.min * 60));
  const total = plan.reduce((a, x) => a + STEPS[x].min, 0), before = plan.slice(0, pos).reduce((a, x) => a + STEPS[x].min, 0);
  const pct = Math.min(100, (before + s.min * frac) / total * 100);
  const bar = $('.track i'); if (bar) { bar.style.width = pct + '%'; $('.track b').style.left = pct + '%'; }
}

/* ---------- La page d'un jour : entraînement, lecture, puis anglais ---------- */
const partsOf = d => ((state.parts ||= {})[d] ||= {});
function dayView(d) {
  stopTimers(); running = false; lessonAfter = null; Q = null; FS = null; dayIndex = d;
  const done = !!state.done[d], p = partsOf(d), readDone = done || p.r, engDone = done || p.e;
  const note = part => { const m = lastMark(d + part); return m ? `📝 ${mark20(m)} / 20` : route(part); };
  const route = part => planFor(d, part).map(x => STEPS[x].icon).join(' ');
  const task = (id, icon, title, sub, ok, locked) => `<button class="task ${ok ? 'ok' : ''} ${!ok && !locked && id !== 'warm' ? 'next' : ''}" id="${id}" ${locked ? 'disabled' : ''}><span>${ok ? '✅' : locked ? '🔒' : icon}</span><b>${title}</b><small>${sub}</small></button>`;
  app.innerHTML = `<div class="row"><button class="small" id="back">🏠</button></div><h2>Day ${d + 1}</h2>
  <div class="card">${task('warm', '🔤', 'Warm-up: Alphabet', 'Trace your letters (any time)', false, false)}
  ${task('readpart', '📚', '1. Reading', readDone ? note('r') : route('r'), readDone, false)}
  ${task('engpart', '🌍', '2. English', engDone ? note('e') : route('e'), engDone, !readDone)}</div>
  ${done ? `<div class="card center"><p class="stamp">${STICKERS[d % STICKERS.length]}<span>✔ Day ${d + 1} done!</span></p></div>` : ''}`;
  $('#back').onclick = home;
  $('#warm').onclick = () => alphabetView('a', () => dayView(d));
  $('#readpart').onclick = () => startPart(d, 'r');
  $('#engpart').onclick = () => startPart(d, 'e');
  if (!done) later(() => say(readDone ? 'Now, English! Tap the English button.' : 'Tap Reading to start!', .85), 400);
  scrollTo(0, 0);
}
function startPart(d, part) {
  dayIndex = d; D = PROGRAM[d]; FS = null;
  // Reprendre là où il s'est arrêté, sinon commencer la partie.
  if (state.day !== d || STEPS[state.step]?.part !== part || !planFor(d, part).includes(state.step)) { state.day = d; state.step = planFor(d, part)[0]; state.spent = 0; state.tally = null; }
  if (state.tally?.k !== d + part) state.tally = { k:d + part, t:`Day ${d + 1} · ${AREAS[part]}`, ok:0, n:0 };
  save(); intro();
}
// Consigne lue à voix haute (les deux premières fois), puis le mot ou le son à trouver.
let instr = '', instrUsed = false;
const heardInstr = {};
const speakable = t => t.replace(/[\u{1F000}-\u{1FFFF}\u2600-\u27BF\uFE0F\u200D]/gu, '').trim();
function thenSay(fn) {
  instrUsed = true;
  if (!instr) return later(fn, 300);
  let gone = false; const go = () => { if (!gone) { gone = true; later(fn, 250); } };
  later(() => say(instr, .85, go), 300); later(go, 1300 + instr.length * 95);
}
function frame(html, title) {
  stopTimers(); slipped = false; lastSaid = ''; frButton.classList.remove('pulse');
  const s = STEPS[state.step];
  app.innerHTML = `<div class="top"><button class="small" id="home" aria-label="Stop">🏠</button><div class="track"><i></i><b>🏎️</b></div><button class="small" id="skip" aria-label="Parent: hold to skip">⏭</button></div>
  <h2>${title || (s ? `${AREAS[s.part]} · ${s.name}` : '')}</h2>${html}`;
  $('#home').onclick = askStop;
  const help = $('.card p');
  instr = ''; instrUsed = false;
  if (help) {
    const text = speakable(help.textContent), n = heardInstr[text] = (heardInstr[text] || 0) + 1;
    if (n <= 2) instr = text;
    later(() => { if (!instrUsed && instr) say(instr, .85); }, 350);
    const b = document.createElement('button'); b.className = 'small'; b.textContent = '👂 Help';
    b.onclick = () => say(text, .8); help.append(' ', b);
  }
  // Appui long de 2 s pour passer (réservé au parent)
  const skip = $('#skip'); let hold;
  if (FS) skip.style.visibility = 'hidden';
  skip.onpointerdown = () => hold = setTimeout(finishStep, 2000);
  skip.onpointerup = skip.onpointerleave = () => clearTimeout(hold);
  progress();
}
// Le bouton maison demande d'abord : on ne quitte pas une séance par erreur.
function askStop() {
  const was = running; running = false;
  const o = document.createElement('div'); o.className = 'overlay';
  o.innerHTML = `<div class="card center"><div class="huge">🛑</div><h2>Stop now?</h2><div class="row"><button class="big" id="keep">▶ Keep going</button><button id="leave">🏠 Stop</button></div></div>`;
  document.body.append(o); say('Do you want to stop?', .85);
  o.querySelector('#keep').onclick = () => { o.remove(); running = was; };
  o.querySelector('#leave').onclick = () => { o.remove(); save(); home(); };
}
function intro() {
  running = false; stopTimers();
  const s = STEPS[state.step];
  if (s.skip?.()) return finishStep();
  const plan = planFor(dayIndex, s.part), pos = plan.indexOf(state.step);
  frame(`<div class="route">${plan.map((x, k) => `<span class="${k < pos ? 'past' : k === pos ? 'on' : ''}">${STEPS[x].icon}</span>`).join('<i>›</i>')}</div>
  <div class="card center"><div class="huge">${s.icon}</div><h2>${s.name}</h2><p>${s.tell}</p><div class="row"><button class="big pulse" id="ok">Start ▶</button></div></div>`);
  const go = () => { running = true; round = 0; s.run(); }, screen = app.firstElementChild;
  $('#ok').onclick = go;
  // Démarre tout seul après la consigne (sauf si on a mis en pause, ou si on est en train de traduire).
  const auto = () => {
    if (!document.contains(screen)) return;
    if (document.hidden || frOn || $('.overlay')) return later(auto, 700);
    go();
  };
  thenSay(() => later(auto, 1500));
}
// Après chaque manche : nouvelle manche tant que le temps de l'activité n'est pas écoulé.
function again() {
  round++;
  if (state.spent >= STEPS[state.step].min * 60) finishStep(); else STEPS[state.step].run();
}
function finishStep() {
  running = false; stopTimers(); Q = null;
  const part = STEPS[state.step].part, plan = planFor(dayIndex, part), next = plan[plan.indexOf(state.step) + 1];
  state.spent = 0;
  if (next === undefined) return finishPart(part);
  state.step = next; save();
  if (PAUSE_BEFORE.includes(next)) pause(); else intro();
}
function pause() {
  const msg = BREAKS[PAUSE_BEFORE.indexOf(state.step) % BREAKS.length];
  frame(`<div class="card center"><div class="huge">🚩</div><h2>Pit stop!</h2><p>${msg}</p><div class="row"><button class="big" id="ok">I am ready!</button></div></div>`);
  $('#ok').onclick = intro;
}
// Une partie terminée est validée ; les deux parties valident le jour.
function finishPart(part) {
  const p = partsOf(dayIndex), s = state.tally, d = dayIndex;
  p[part] = today(); state.step = null; state.spent = 0; state.tally = null; saveMark(s); save();
  if (p.r && p.e && !state.done[dayIndex]) return finishDay();
  app.innerHTML = `<h1>Well done! ✅</h1><div class="card center"><div class="huge">${part === 'r' ? '📚' : '🌍'}</div><h2>${part === 'r' ? 'Reading' : 'English'} is done!</h2>${markCard(s)}<div class="row"><button class="small" id="stop">🏠 Stop</button><button class="big pulse" id="ok">${p.e ? 'Finish ✔' : 'Now English ▶'}</button></div></div>`;
  $('#ok').onclick = () => p.e ? dayView(d) : startPart(d, 'e');
  $('#stop').onclick = home; confetti(30); say(sayMark(s), .85);
}
function finishDay() {
  state.done[dayIndex] = today(); save();
  const marks = ['r', 'e'].map(x => [x, lastMark(dayIndex + x)]).filter(x => x[1]);
  const total = marks.reduce((a, [, m]) => ({ ok:a.ok + m.ok, n:a.n + m.n }), { ok:0, n:0 });
  app.innerHTML = `<h1>Finish line! 🏁</h1><div class="card center"><div class="huge">🏆</div><h2>Day ${dayIndex + 1} complete!</h2><p class="stamp">${STICKERS[dayIndex % STICKERS.length]}<span>✔ ${new Date().toLocaleDateString('en-GB', { day:'numeric', month:'long' })}</span></p>${markCard(total)}<p>${marks.map(([x, m]) => `${AREAS[x]} : <b>${mark20(m)} / 20</b>`).join('<br>')}</p><p>You have ⭐ ${state.stars} stars and 🧠 ${learned()} things in your brain.</p><div class="row"><button class="big" id="ok">Hooray!</button></div></div>`;
  $('#ok').onclick = home; confetti(50); say('Finish line! ' + (total.n ? sayMark(total) : 'You are a champion!'), .85);
}

/* ---------- Outils de jeu ---------- */
const soundsUpTo = d => PROGRAM.slice(0, d + 1).flatMap(x => x.new);
const graphemes = w => w.match(/qu|ck|ff|ll|ss|zz|sh|ch|th|ng|ee|oo|ai|oa|ar|./g).map(g => g);
// Découpe seulement avec les digraphes déjà appris.
function split(word) {
  const known = new Set(soundsUpTo(dayIndex)), out = [];
  for (let i = 0; i < word.length;) {
    const two = word.slice(i, i + 2);
    if (two.length === 2 && known.has(two)) { out.push(two); i += 2; } else out.push(word[i++]);
  }
  return out;
}
const pool = () => PROGRAM.slice(Math.max(0, dayIndex - 3), dayIndex + 1).flatMap(x => x.words)
  .filter((w, i, a) => a.findIndex(y => y[0] === w[0]) === i);
const others = (list, item, n) => shuffle(list.filter(x => x[1] !== item[1])).filter((x, i, a) => a.findIndex(y => y[1] === x[1]) === i).slice(0, n);

// Après une erreur : on fait réentendre. Après deux (ou une, en mode Try) : la bonne réponse clignote.
function choices(options, good, html, onGood, opts = {}) {
  const box = $('.choices'); let miss = 0, goodBtn;
  shuffle(options).forEach(o => {
    const b = document.createElement('button'); b.className = 'pic'; b.innerHTML = html(o);
    if (o === good) goodBtn = b;
    b.onclick = () => {
      if (box.dataset.won) return;
      if (o === good) { box.dataset.won = 1; b.classList.remove('hint'); b.classList.add('good'); const first = !miss; reward(opts.quiz !== false); onGood(first); }
      else {
        miss++; b.classList.add('bad'); b.disabled = true; beep(false); frButton.classList.add('pulse'); // l'aide en français se fait remarquer
        later(() => $('#hear')?.click(), 450);
        if (miss >= (opts.hintAfter || 2)) goodBtn.classList.add('hint');
      }
    };
    box.append(b);
  });
}
// Pour les jeux de lettres à placer : après deux erreurs, la bonne lettre clignote.
function tileMiss(bank, want, m) {
  if (++m.miss < 2) return;
  [...bank.children].find(x => x.textContent === want && !x.disabled)?.classList.add('hint');
}

/* ---------- Alphabet ---------- */
const ABC = 'abcdefghijklmnopqrstuvwxyz'.split('');
const key = l => l === 'q' ? 'qu' : l;
// Tracer la lettre au doigt ou à la souris par-dessus le modèle
function tracePad(letter) {
  const c = $('#pad'), x = c.getContext('2d');
  const clear = () => {
    x.clearRect(0, 0, 600, 400); x.fillStyle = '#cbd5e1'; x.textAlign = 'center';
    x.font = '260px ui-rounded, "Comic Sans MS", sans-serif'; x.fillText(letter.toUpperCase() + ' ' + letter, 300, 290);
  };
  let down = false;
  const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * 600 / r.width, (e.clientY - r.top) * 400 / r.height]; };
  c.onpointerdown = e => { down = true; c.setPointerCapture(e.pointerId); x.beginPath(); x.moveTo(...at(e)); };
  c.onpointermove = e => { if (!down) return; x.lineTo(...at(e)); x.strokeStyle = '#f97316'; x.lineWidth = 18; x.lineCap = x.lineJoin = 'round'; x.stroke(); };
  c.onpointerup = c.onpointercancel = () => down = false;
  $('#erase').onclick = clear; clear();
}
const letterCard = (l, extra) => {
  const [w, e] = SOUNDS[key(l)];
  return `<div class="card center"><div class="word">${l.toUpperCase()} ${l}</div><div style="font-size:56px">${e}</div><p>${w}</p>
  <div class="row"><button class="blue" id="name">🔤 Name</button><button class="blue" id="sound">🔊 Sound</button></div>
  <p>Trace the letter with your finger.</p><canvas id="pad" width="600" height="400"></canvas>
  <div class="row"><button id="erase">🧽 Again</button>${extra}</div></div>`;
};
function bindLetter(l) {
  $('#name').onclick = () => say(l.toUpperCase() + '.', .7);
  $('#sound').onclick = () => playSound(key(l));
  tracePad(l);
}
function alphabetView(letter, back = home) {
  stopTimers(); running = false; FS = null;
  app.innerHTML = `<div class="row"><button class="small" id="back">🏠</button></div><h2>🔤 My Alphabet</h2>
  ${letter ? letterCard(letter, `<button class="big" id="nextl">${letter === 'z' ? 'Finish ✔' : 'Next letter ▶'}</button>`) : ''}<div class="card"><div class="abc">${ABC.map(l => `<button data-l="${l}" class="${l === letter ? 'lit' : ''}">${l.toUpperCase()}${l}</button>`).join('')}</div></div>`;
  $('#back').onclick = back;
  const open = l => { alphabetView(l, back); playSound(key(l)); };
  app.querySelectorAll('[data-l]').forEach(b => b.onclick = () => open(b.dataset.l));
  if (letter) { bindLetter(letter); $('#nextl').onclick = () => { reward(false); letter === 'z' ? back() : open(ABC[ABC.indexOf(letter) + 1]); }; }
  scrollTo(0, 0);
}
/* ---------- Associations de deux lettres ---------- */
const KINDS = { family:['🏠 Word families', 'Read the two letters together.'], team:['🤝 Two letters, one sound', 'These two letters make one sound.'], blend:['🚂 Two letters, two sounds', 'Say both sounds, fast.'] };
const mark = (w, t) => w.replace(t, `<mark>${t}</mark>`);
function teamCard([t, kind, words]) {
  return `<div class="card center"><div class="word">${t}</div><p>${KINDS[kind][1]} Tap each word, listen and repeat.</p>
  <div class="choices">${words.map(([w, e]) => `<button class="pic daily" data-say="${w}">${e}<span>${mark(w, t)}</span></button>`).join('')}</div></div>`;
}
const teamOfDay = d => Math.floor(d * TEAMS.length / PROGRAM.length);
// Deux exercices : écrire les lettres qui manquent, ou les reconnaître à l'oreille.
function teamQuiz(list, round, next) {
  const team = shuffle(list)[0], [t, , words] = team, [w, e] = shuffle(words)[0];
  const wrong = shuffle(TEAMS.map(x => x[0]).filter(x => x !== t && !w.includes(x))).slice(0, 3);
  const gap = round % 2;
  const html = `<div class="card center"><div class="huge">${e}</div><p>${gap ? 'Which two letters are missing?' : 'Listen. Which two letters can you hear?'}</p>
  ${gap ? `<div class="word">${w.replace(t, '__')}</div>` : ''}<div class="row"><button class="blue" id="hear">🔊 Listen</button></div><div class="choices"></div></div>`;
  next(html);
  $('#hear').onclick = () => say(w, .65); thenSay(() => say(w, .65));
  return { team:t, word:w, options:[t, ...wrong] };
}
function teamsView(t) {
  stopTimers(); running = false; FS = null;
  const team = TEAMS.find(x => x[0] === t);
  app.innerHTML = `<div class="row"><button class="small" id="back">🏠</button><button class="blue" id="quiz">⭐ Play</button></div><h2>🤝 Letter Teams</h2>
  ${team ? teamCard(team) : ''}${Object.entries(KINDS).map(([k, [name]]) => `<div class="card center"><h2 style="font-size:20px">${name}</h2><div class="abc">${TEAMS.filter(x => x[1] === k).map(x => `<button data-t="${x[0]}" class="${x[0] === t ? 'lit' : ''}">${x[0]}</button>`).join('')}</div></div>`).join('')}`;
  $('#back').onclick = home;
  $('#quiz').onclick = () => startFree(team ? `🤝 Letter Teams · ${t}` : '🤝 Letter Teams', team ? 6 : 10, i => teamsPlay(team ? [team] : TEAMS, i), () => teamsView());
  app.querySelectorAll('[data-t]').forEach(b => b.onclick = () => teamsView(b.dataset.t));
  bindWords(); scrollTo(0, 0);
}
function teamsPlay(list, n) {
  stopTimers(); slipped = false;
  const q = teamQuiz(list, n, html => { app.innerHTML = `<div class="row"><button class="small" id="back">⬅</button></div>${freeCount()}${html}`; });
  $('#back').onclick = () => teamsView();
  choices(q.options, q.team, o => o, () => { say(q.word); freeNext(1500); });
}
function teamsGame() {
  const i = teamOfDay(dayIndex);
  if (round === 0) {
    frame(teamCard(TEAMS[i]) + '<div class="row"><button class="big" id="ok">Play ▶</button></div>');
    bindWords(); $('#ok').onclick = () => { reward(false); again(); };
    return;
  }
  const list = round % 3 ? [TEAMS[i]] : TEAMS.slice(0, i + 1);
  const q = teamQuiz(list, round, frame);
  choices(q.options, q.team, o => o, () => { say(q.word); later(again, 1500); });
}

/* ---------- Lecture libre : les histoires des jours ouverts ---------- */
function readingView(d) {
  stopTimers(); running = false; FS = null;
  app.innerHTML = `<div class="row"><button class="small" id="back">🏠</button></div><h2>📚 My Texts</h2>
  <div class="card center"><div class="menu">${TEXTS.map((x, i) => `<button data-x="${i}"><span>${x[3]}</span>${x[0]}</button>`).join('')}</div></div><h2>My Stories</h2>
  ${PROGRAM.slice(0, d + 1).map((x, i) => `<div class="card center story"><h2>Story ${i + 1}</h2>${x.story.map(line => `<div>${line.split(' ').map(w => `<button data-w>${w}</button>`).join('')}</div>`).join('')}</div>`).reverse().join('')}`;
  $('#back').onclick = home;
  bindStory();
  app.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { const x = +b.dataset.x; startFree('📚 My Texts', 5, i => textView((x + i) % TEXTS.length), () => readingView(nextDay())); });
  scrollTo(0, 0);
}
const bindStory = () => app.querySelectorAll('.story [data-w]').forEach(b => b.onclick = () => say(b.textContent.replace(/[^A-Za-z' -]/g, ''), .6));
function textView(i) {
  stopTimers(); slipped = false;
  const [title, lines, question, good, ...wrong] = TEXTS[i];
  app.innerHTML = `<div class="row"><button class="small" id="back">⬅</button><button class="blue" id="all">🔊 Read to me</button></div>${freeCount()}
  <div class="card center story"><h2>${title}</h2>${lines.map(l => `<div>${l.split(' ').map(w => `<button data-w>${w}</button>`).join('')}</div>`).join('')}</div>
  <div class="card center"><h2>${question}</h2><div class="choices"></div></div>`;
  $('#back').onclick = () => readingView(nextDay());
  $('#all').onclick = () => say(lines.join(' '), .7);
  bindStory();
  choices([good, ...wrong], good, o => o, () => { say('Well done!'); freeNext(1800); });
  scrollTo(0, 0);
}

/* ---------- Lecture ---------- */
function blendGame() {
  const words = round < D.words.length ? D.words : pool();
  const item = words[round % words.length], parts = split(item[0]);
  if (lvl() >= 3) {
    frame(`<div class="card center"><p>Read the word by yourself. Which picture is it?</p><div class="word">${item[0]}</div><div class="choices"></div></div>`);
    choices([item, ...others(pool(), item, lvl() + 1)], item, o => o[1], first => { touched(ITEM('w', item[0]), first); say(item[0]); later(again, 1400); });
    return;
  }
  frame(`<div class="card center"><p>Tap each sound, from left to right. Then blend!</p>
  <div class="letters">${parts.map(p => `<button class="tile">${p}</button>`).join('')}</div>
  <div class="row"><button class="blue" id="blend" disabled>🚗 Blend it!</button></div><div id="after"></div></div>`);
  const tiles = [...app.querySelectorAll('.tile')]; let next = 0;
  tiles.forEach((t, i) => t.onclick = () => {
    playSound(parts[i]); t.classList.remove('lit'); void t.offsetWidth; t.classList.add('lit');
    if (i === next && ++next === parts.length) $('#blend').disabled = false;
  });
  $('#blend').onclick = () => {
    $('#blend').disabled = true;
    // La voix ne dit pas le mot : l'enfant le lit lui-même, puis choisit l'image.
    $('#after').innerHTML = `<p>Slide the sounds together. Which picture is it?</p><div class="choices"></div>`;
    choices([item, ...others(pool(), item, lvl() + 1)], item, o => o[1], first => { touched(ITEM('w', item[0]), first); say(item[0]); later(again, 1500); });
  };
}
function buildGame() {
  const words = pool(), item = round < D.words.length ? D.words[D.words.length - 1 - round] : shuffle(words)[0];
  // Une manche sur deux : lire le mot seul, sans la voix, puis trouver l'image.
  if (round % 2) {
    const w = shuffle(words)[0];
    frame(`<div class="card center"><p>Read the word by yourself. Which picture is it?</p><div class="word">${w[0]}</div><div class="choices"></div></div>`);
    choices([w, ...others(words, w, lvl() + 1)], w, o => o[1], first => { touched(ITEM('w', w[0]), first); say(w[0]); later(again, 1400); });
    return;
  }
  const parts = split(item[0]);
  const extra = shuffle(soundsUpTo(dayIndex).filter(s => !parts.includes(s))).slice(0, lvl() + 1);
  frame(`<div class="card center"><div class="huge">${item[1]}</div><div class="row"><button id="hear">🔊 Listen</button></div>
  <div class="letters">${parts.map(() => '<span class="slot"></span>').join('')}</div><div class="letters" id="bank"></div></div>`);
  $('#hear').onclick = () => say(item[0], .6); thenSay(() => say(item[0], .6));
  const slots = [...app.querySelectorAll('.slot')], m = { miss:0 }; let n = 0;
  shuffle(parts.concat(extra)).forEach(p => {
    const b = document.createElement('button'); b.className = 'tile'; b.textContent = p;
    b.onclick = () => {
      if (p !== parts[n]) { b.classList.add('bad'); beep(false); setTimeout(() => b.classList.remove('bad'), 500); tileMiss($('#bank'), parts[n], m); return; }
      m.miss = 0; b.classList.remove('hint'); playSound(p); slots[n++].textContent = p; b.disabled = true;
      if (n === parts.length) { reward(); later(() => say(item[0]), 500); later(again, 1800); }
    };
    $('#bank').append(b);
  });
}
function storyGame() {
  const tricky = D.tricky.map(x => x.toLowerCase());
  // Première manche : histoire du jour. Ensuite : relecture des histoires précédentes.
  let S = round === 0 ? D : PROGRAM[Math.max(0, dayIndex - (round - 1) % (dayIndex + 1))];
  if (round && lvl() >= 2) { const t = TEXTS[(dayIndex + round - 1) % TEXTS.length]; S = { story:t[1], q:t.slice(2) }; }
  frame(`<div class="card center story"><p>Read aloud. Tap a word only if you need help. <span style="color:#7c3aed">Purple words</span> are tricky words.</p>
  ${S.story.map(line => `<div>${line.split(' ').map(w => `<button class="${tricky.includes(w.toLowerCase().replace(/[^a-z]/g, '')) ? 'tricky' : ''}">${w}</button>`).join('')}</div>`).join('')}
  <div class="row"><button class="big" id="ok">I read it!</button></div></div>`);
  app.querySelectorAll('.story div:not(.row) button').forEach(b => b.onclick = () => {
    b.classList.add('lit'); say(b.textContent.replace(/[^A-Za-z' -]/g, ''), .6); setTimeout(() => b.classList.remove('lit'), 900);
  });
  $('#ok').onclick = () => {
    frame(`<div class="card center"><h2>${S.q[0]}</h2><div class="choices"></div></div>`);
    const opts = S.q.slice(1);
    choices(opts.slice(), opts[0], o => o, () => later(again, 1200));
    say(S.q[0]);
  };
}

/* ---------- Anglais ---------- */
// Les 5 mots du jour : image + mot écrit, on touche l'image pour entendre. Aucune traduction.
const wordGrid = words => `<div class="choices">${words.map(([w, e]) => `<button class="pic daily" data-say="${w}">${e}<span>${w}</span></button>`).join('')}</div>`;
function bindWords(onTap) {
  app.querySelectorAll('[data-say]').forEach(b => b.onclick = () => {
    say(b.dataset.say, .7); b.classList.remove('lit'); void b.offsetWidth; b.classList.add('lit'); onTap?.(b);
  });
}
// Imagier : les mots des jours déjà ouverts
function pictureBook(d) {
  stopTimers(); running = false;
  app.innerHTML = `<div class="row"><button class="small" id="back">🏠</button></div>
  ${PROGRAM.slice(0, d + 1).map((x, i) => `<div class="card center"><h2>Day ${i + 1}</h2>${wordGrid(x.daily)}</div>`).reverse().join('')}`;
  $('#back').onclick = home; bindWords(); scrollTo(0, 0);
}

function listenGame() {
  const E = D.english, sentence = round % 3 === 2;
  const list = sentence ? E.phrases : E.words;
  const good = shuffle(list)[0];
  if (lvl() >= 2 && round % 2) {
    const reading = lvl() >= 3 ? E.phrases : E.words, g = shuffle(reading)[0];
    frame(`<div class="card center"><p>Read and find the picture.</p><div class="word" style="font-size:36px">${g[0]}</div><div class="choices"></div></div>`);
    choices([g, ...others(reading, g, lvl() + 1)], g, o => o[1], () => { say(g[0]); later(again, 1600); });
    return;
  }
  frame(`<div class="card center"><p>Listen and find the picture.</p><div class="row"><button class="blue" id="hear">🔊 Again</button></div><div class="choices"></div></div>`);
  $('#hear').onclick = () => say(good[0], .75);
  choices([good, ...others(list, good, lvl() + 1)], good, o => o[1], first => { ['e', 'd'].forEach(k => touched(ITEM(k, good[0]), first)); $('.card p').textContent = good[0]; later(again, 1600); });
  thenSay(() => say(good[0], .75));
}
function sentenceGame() {
  const E = D.english, [text, e] = E.phrases[round % E.phrases.length];
  const words = text.split(' ');
  frame(`<div class="card center"><div class="huge">${e}</div><div class="row"><button class="blue" id="hear">🔊 Listen</button></div>
  <div class="letters" id="line"></div><div class="letters" id="bank"></div></div>`);
  $('#hear').onclick = () => say(text, .7); if (lvl() < 3) thenSay(() => say(text, .7));
  let n = 0; const m = { miss:0 };
  const trap = lvl() >= 4 ? shuffle(E.phrases.flatMap(x => x[0].split(' ')).filter(x => !words.includes(x))).slice(0, 1) : [];
  shuffle(words.concat(trap)).forEach(w => {
    const b = document.createElement('button'); b.textContent = w;
    b.onclick = () => {
      if (w !== words[n]) { b.classList.add('bad'); beep(false); setTimeout(() => b.classList.remove('bad'), 500); tileMiss($('#bank'), words[n], m); return; }
      m.miss = 0; n++; const s = document.createElement('button'); s.className = 'good'; s.textContent = w; $('#line').append(s); b.remove();
      if (n === words.length) { reward(); later(() => say(text), 200); later(again, 2600); }
    };
    $('#bank').append(b);
  });
}
function missingGame() {
  const list = D.english.phrases, [text, e] = list[round % list.length];
  const words = text.replace(/[.,?!]/g, '').split(' ');
  const good = shuffle(words.filter(w => w.length > 2))[0];
  const all = [...new Set(PROGRAM.slice(0, dayIndex + 1).flatMap(x => x.english.phrases).flatMap(p => p[0].replace(/[.,?!]/g, '').split(' ')))];
  const wrong = shuffle(all.filter(w => w.length > 2 && !words.includes(w))).slice(0, 5);
  frame(`<div class="card center"><div class="huge">${e}</div><p>Read the sentence. Which word is missing?</p>
  <div class="word" style="font-size:32px">${text.replace(new RegExp('\\b' + good + '\\b'), '_____')}</div><div class="choices"></div></div>`);
  choices([good, ...wrong.slice(0, lvl() + 1)], good, o => o, () => { $('.word').textContent = text; say(text); later(again, 2400); });
}
function spellGame() {
  const short = D.english.words.concat(D.daily).filter(w => /^[a-z]{3,7}$/i.test(w[0]));
  const [w, e] = shuffle(short)[0], parts = w.toLowerCase().split('');
  const traps = shuffle('abcdefghijklmnoprstuwy'.split('').filter(c => !parts.includes(c))).slice(0, lvl() - 1);
  frame(`<div class="card center"><div class="huge">${e}</div><p>Listen, then spell the word.</p><div class="row"><button id="hear">🔊 Listen</button></div>
  <div class="letters">${parts.map(() => '<span class="slot"></span>').join('')}</div><div class="letters" id="bank"></div></div>`);
  $('#hear').onclick = () => say(w, .6); thenSay(() => say(w, .6));
  const slots = [...app.querySelectorAll('.slot')], m = { miss:0 }; let n = 0;
  shuffle(parts.concat(traps)).forEach(p => {
    const b = document.createElement('button'); b.className = 'tile'; b.textContent = p;
    b.onclick = () => {
      if (p !== parts[n]) { b.classList.add('bad'); beep(false); setTimeout(() => b.classList.remove('bad'), 500); tileMiss($('#bank'), parts[n], m); return; }
      m.miss = 0; b.classList.remove('hint'); slots[n++].textContent = p; b.disabled = true;
      if (n === parts.length) { reward(); later(() => say(w), 300); later(again, 1700); }
    };
    $('#bank').append(b);
  });
}
function memoryGame() {
  const picks = shuffle(D.english.words).slice(0, 6);
  const cards = shuffle(picks.flatMap(p => [{ p, t:p[1] }, { p, t:p[0], txt:true }]));
  frame(`<div class="card center"><p>Match each word with its picture.</p><div class="choices" style="grid-template-columns:repeat(3,1fr)"></div></div>`);
  let first, lock = false, found = 0;
  cards.forEach(c => {
    const b = document.createElement('button'); b.className = 'mem blue'; b.textContent = '🏁';
    b.onclick = () => {
      if (lock || b.textContent !== '🏁') return;
      b.textContent = c.t; b.classList.remove('blue'); if (c.txt) b.classList.add('txt'); say(c.p[0]);
      if (!first) { first = { b, c }; return; }
      const a = first; first = null;
      if (a.c.p === c.p) { a.b.classList.add('good'); b.classList.add('good'); reward(false); if (++found === picks.length) later(again, 1500); }
      else { lock = true; later(() => { [a.b, b].forEach(x => { x.textContent = '🏁'; x.classList.add('blue'); x.classList.remove('txt'); }); lock = false; }, 1300); }
    };
    $('.choices').append(b);
  });
}
function moveGame() {
  const E = D.english, i = round % (E.words.length + E.phrases.length);
  const isWord = i < E.words.length, [t, e] = isWord ? E.words[i] : E.phrases[i - E.words.length];
  const ask = isWord ? ['Act it out, mime it or draw it in the air.', 'Say it loudly, then whisper it.', 'Make a sentence with this word.'][i % 3] : 'Read the sentence aloud and act it out.';
  frame(`<div class="card center"><div class="huge">${e}</div><div class="word" style="font-size:36px">${t}</div><p>${ask}</p>
  <div class="row"><button id="hear">🔊 Listen</button><button class="big" id="ok">Done! ✋</button></div></div>`);
  $('#hear').onclick = () => say(t, .7);
  $('#ok').onclick = () => { reward(false); again(); };
}

/* ---------- Espace parent (en français) ---------- */
function gate() {
  const a = 6 + Math.random() * 4 | 0, b = 6 + Math.random() * 4 | 0;
  app.innerHTML = `<div class="card center parent"><h2>Espace parent</h2><p>Combien font ${a} × ${b} ?</p><input id="ans" inputmode="numeric" size="5">
  <div class="row"><button class="small blue" id="ok">Entrer</button><button class="small" id="back">Retour</button></div></div>`;
  $('#back').onclick = home;
  $('#ok').onclick = () => +$('#ans').value === a * b ? parents() : gate();
}
function calendar() {
  const left = 21 - Object.keys(state.done).length || 21;
  if (NATIVE) return NATIVE.addReminder(KEY, +state.time.split(':')[0], +state.time.split(':')[1], left);
  const [h, m] = state.time.split(':'), d = new Date(); d.setHours(+h, +m, 0, 0);
  if (d < new Date()) d.setDate(d.getDate() + 1);
  const p = n => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(+h)}${p(+m)}00`;
  const ics = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Turbo Readers//FR','BEGIN:VEVENT',`UID:turbo-${Date.now()}@local`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,`DTSTART:${stamp}`,'DURATION:PT45M',`RRULE:FREQ=DAILY;COUNT=${21 - Object.keys(state.done).length || 21}`,
    'SUMMARY:🏎️ Turbo Readers : la séance du jour','BEGIN:VALARM','TRIGGER:PT0M','ACTION:DISPLAY','DESCRIPTION:Turbo Readers','END:VALARM','END:VEVENT','END:VCALENDAR'].join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([ics], { type:'text/calendar' }));
  link.download = 'turbo-readers-rappels.ics'; link.click();
}
/* ---------- Sauvegarde dans un fichier (progression + voix enregistrées) ---------- */
const toData = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
async function exportData() {
  const recordings = {};
  for (const k of await rec('readonly', s => s.getAllKeys()) || []) recordings[k] = await toData(await rec('readonly', s => s.get(k)));
  const text = JSON.stringify({ app:'turbo-readers', schema:SCHEMA, version:APP_VERSION, exported:new Date().toISOString(), state, recordings });
  const name = `turbo-readers-sauvegarde-${today()}.json`;
  if (NATIVE) return NATIVE.exportFile(KEY, name, text);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type:'application/json' })); a.download = name; a.click();
}
async function importData(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch {}
  if (data?.app !== 'turbo-readers' || !data.state) return alert('Ce fichier n\'est pas une sauvegarde de Turbo Readers.');
  const days = Object.keys(data.state.done || {}).length;
  if (!confirm(`Restaurer la sauvegarde du ${(data.exported || '').slice(0, 10)} (${days} jours terminés) ? La progression actuelle sera remplacée.`)) return;
  const restored = migrate(data.state);
  Object.keys(state).forEach(k => delete state[k]); Object.assign(state, restored);
  for (const [k, url] of Object.entries(data.recordings || {})) {
    const blob = await (await fetch(url)).blob(); await rec('readwrite', s => s.put(blob, k));
  }
  save(); pickVoice(); alert('Progression restaurée.'); parents();
}

/* ---------- Mises à jour : seulement quand le parent le demande (Espace parent) ---------- */
const LOCAL_MAC = location.port === '8777';
const ON_SITE = location.hostname.endsWith('github.io');
let localVersion = {};
async function updateCard() {
  localVersion = await fetch('version.json', { cache:'no-store' }).then(r => r.json()).catch(() => ({}));
  const label = NATIVE?.currentVersion ? NATIVE.currentVersion(KEY) : `${localVersion.version || APP_VERSION} (n° ${localVersion.build || '?'})`;
  const canCheck = NATIVE?.checkUpdate || (LOCAL_MAC && localVersion.updateUrl);
  return `<p>Version installée : ${label}.${ON_SITE ? ' Le site est toujours à jour.' : ''}</p>
  ${canCheck ? '<div class="row"><button class="small blue" id="check">🔍 Vérifier les mises à jour</button></div><div id="updres"></div>' : ''}`;
}
const updRes = html => { const r = $('#updres'); if (r) r.innerHTML = html; };
function showCheck(o) {
  const btn = $('#check'); if (btn) { btn.disabled = false; btn.textContent = '🔍 Vérifier les mises à jour'; }
  if (!o?.ok) return updRes('<p>Impossible de vérifier : la tablette ou l\'ordinateur n\'a peut-être pas Internet.</p>');
  if (o.apkNeeded) return updRes(`<p><b>Nouvelle version ${o.latestVersion} (n° ${o.latestBuild}).</b> Elle demande une nouvelle application : téléchargez-la puis ouvrez le fichier. Android propose « Mettre à jour » et la progression est gardée.</p><div class="row"><button class="small blue" id="apk">⬇️ Télécharger la nouvelle application</button></div>`), $('#apk').onclick = () => location.href = o.apkUrl;
  if (!o.newer) return updRes('<p>✅ L\'application est à jour.</p>');
  updRes(`<p><b>Nouvelle version disponible : ${o.latestVersion} (n° ${o.latestBuild}).</b> La progression sera gardée.</p><div class="row"><button class="small blue" id="install">✨ Mettre à jour</button></div>`);
  $('#install').onclick = e => {
    e.target.disabled = true; e.target.textContent = '⏳ Mise à jour…'; save();
    if (NATIVE) return NATIVE.installUpdate(KEY);
    fetch('/__update', { method:'POST' }).then(r => r.text()).catch(() => '').then(t => window.__updateInstalled(t === 'ok'));
  };
}
window.__updateChecked = showCheck;
window.__updateInstalled = ok => {
  if (!ok) return updRes('<p>❌ La mise à jour n\'a pas pu se faire. Rien n\'a été changé : réessayez plus tard.</p>');
  save(); NATIVE ? NATIVE.reload(KEY) : location.reload();
};
async function checkUpdates(btn) {
  btn.disabled = true; btn.textContent = '⏳ Vérification…'; updRes('');
  if (NATIVE) return NATIVE.checkUpdate(KEY);
  const remote = await fetch('/__check', { cache:'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
  showCheck(remote ? { ok:true, latestVersion:remote.version, latestBuild:remote.build, newer:remote.build > localVersion.build } : { ok:false });
}

let recorder;
async function record(g, btn) {
  if (recorder?.state === 'recording') { recorder.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio:true }), chunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = e => chunks.push(e.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      await rec('readwrite', s => s.put(new Blob(chunks, { type:recorder.mimeType }), g));
      btn.textContent = '🎙️ Refaire ✅';
    };
    recorder.start(); btn.textContent = '⏹ Arrêter';
    setTimeout(() => recorder.state === 'recording' && recorder.stop(), 3000);
  } catch { alert('Le micro n\'est pas disponible. Autorisez-le, et utilisez l\'application en https.'); }
}
// Révision espacée : ce que l'enfant a appris, ce qui revient bientôt, ce qui lui résiste.
function memoryCard() {
  const all = Object.values(cards()), now = dayNo();
  const strong = all.filter(c => c.ivl >= STRONG).length, due = all.filter(c => c.due <= now).length;
  const week = Array.from({ length:7 }, (_, i) => all.filter(c => c.due === now + i + 1).length);
  const hard = all.filter(c => c.lapses).sort((a, b) => b.lapses - a.lapses).slice(0, 10);
  const label = { s:'son', w:'mot à lire', t:'mot-outil', e:'mot anglais', d:'mot du quotidien' };
  return `<div class="card"><h2>🧠 Mémoire (révision espacée)</h2>
  <p>Comme Anki : chaque son ou mot appris revient après 1 jour, puis 3 jours, puis à des intervalles de plus en plus longs, tant qu'il est réussi du premier coup. Une erreur le fait revenir dans la même séance, puis le lendemain. Chaque partie commence par les révisions du jour (15 au maximum).</p>
  <p>Chaque nouveauté passe par trois écrans : <b>👀 Look</b> (on montre et on fait entendre), <b>✋ Try</b> (deux choix, aide immédiate), <b>🧠 Remember</b> (l'exercice de mémoire, qui compte).</p>
  <p><b>${all.length}</b> éléments appris · <b>${strong}</b> bien sus (revus à 7 jours ou plus) · <b>${all.length - strong}</b> en cours · <b>${due}</b> à revoir aujourd'hui</p>
  <p>À revoir les 7 prochains jours : ${week.map((n, i) => `J+${i + 1} : ${n}`).join(' · ')}</p>
  ${hard.length ? `<p>Les plus difficiles : ${hard.map(c => `<b>${c.v}</b> (${label[c.k]}, ${c.lapses} oubli${c.lapses > 1 ? 's' : ''})`).join(', ')}</p>` : ''}</div>`;
}
// Les notes des séances, de la plus récente à la plus ancienne.
function notesCard() {
  const all = (state.notes || []).slice().reverse(), day = d => d.split('-').reverse().slice(0, 2).join('/');
  return `<div class="card"><h2>📝 Notes sur 20</h2><p>Chaque séance s'enchaîne jusqu'à la fin et donne une note : la part des réponses justes du premier coup, ramenée sur 20. Une réponse trouvée après une erreur ou avec la traduction ne compte pas. Les écrans « Look » et « Try » ne sont pas notés.</p>
  ${all.length ? all.slice(0, 20).map(x => `<div class="sound"><span>${day(x.date)} · ${x.t}</span><b>${mark20(x)} / 20</b></div>`).join('') : '<p>Pas encore de note.</p>'}</div>`;
}
async function parents() {
  const have = new Set(await rec('readonly', s => s.getAllKeys()) || []);
  app.innerHTML = `<div class="parent"><div class="row"><button class="small" id="back">← Retour</button></div>
  <div class="card"><h2>⏰ Rappel quotidien</h2><p>Choisissez l'heure, puis ajoutez le fichier à l'agenda du téléphone ou de la tablette. L'agenda sonnera chaque jour, même si l'application est fermée.</p>
  <div class="row"><input type="time" id="time" value="${state.time}"><button class="small blue" id="ics">Ajouter à l'agenda</button></div>
  <p>${NATIVE ? 'L\'agenda de la tablette s\'ouvre avec un événement quotidien déjà rempli : appuyez sur « Enregistrer ».' : 'Si le fichier ne s\'ouvre pas (certains Android), créez un événement quotidien à la main dans l\'agenda.'}</p></div>
  <div class="card"><h2>💾 Sauvegarde de la progression</h2><p>La progression est gardée quand vous installez une nouvelle version. Par sécurité, enregistrez aussi une copie dans un fichier, par exemple une fois par semaine : elle permet de tout récupérer, même sur un autre appareil ou après une désinstallation.</p>
  <div class="row"><button class="small blue" id="export">💾 Enregistrer une copie</button><label class="small file">📂 Restaurer une copie<input type="file" id="import" accept=".json,application/json" hidden></label></div>
  <p>Dernier enregistrement : ${new Date(state.savedAt).toLocaleString('fr-FR')} · version ${APP_VERSION}</p></div>
  <div class="card"><h2>📲 Installer</h2><ul><li><b>iPhone / iPad</b> : ouvrez l'adresse dans Safari → Partager → « Sur l'écran d'accueil ».</li><li><b>Android</b> : ouvrez l'adresse dans Chrome → ⋮ → « Installer l'application ».</li><li><b>Ordinateur (Windows ou Mac)</b> : dans Chrome ou Edge, cliquez sur l'icône d'installation à droite de la barre d'adresse. Avec Safari sur Mac : Fichier → « Ajouter au Dock ».</li><li>La progression et le calendrier sont enregistrés séparément sur chaque appareil : gardez le même appareil pour les 21 jours.</li></ul></div>
  <div class="card"><h2>🗣️ La voix anglaise</h2><p>Choisissez la voix la plus claire, puis testez-la.</p><div class="row"><select id="voice">${englishVoices().map(v => `<option ${voice && v.name === voice.name ? 'selected' : ''}>${v.name}</option>`).join('')}</select><select id="speed">${[[.8,'Lente'],[1,'Normale'],[1.15,'Plus rapide']].map(([v, t]) => `<option value="${v}" ${(state.speed || 1) === v ? 'selected' : ''}>${t}</option>`).join('')}</select><button class="small blue" id="test">🔊 Tester</button></div>
  ${TTS ? `<p>Sur la tablette : Paramètres → Gestion générale (ou Système) → Synthèse vocale → moteur Google → installez les données vocales « English (United States) » ou « English (United Kingdom) ».${TTS.status() === 'missing' ? ' <b>⚠️ Aucune voix anglaise n\'est installée pour l\'instant.</b>' : ''}</p>` : ''}
  <p><b>Aide en français :</b> quand l'enfant ne comprend pas, il touche 🇫🇷. La voix dit la consigne en français, puis chaque mot ou phrase qu'il touche. ${hasFrench() ? '' : '<b>⚠️ Aucune voix française n\'est disponible : la traduction reste seulement écrite.</b>'}</p>
  ${hasFrench() ? '<div class="row"><button class="small blue" id="testfr">🔊 Tester la voix française</button></div>' : ''}
  <p>Meilleure qualité sur Mac : Réglages Système → Accessibilité → Contenu énoncé → Voix système → « Gérer les voix » → Anglais → téléchargez une voix « Premium » ou « améliorée », puis relancez l'application et choisissez-la ici.</p></div>
  <div class="card"><h2>🎙️ Les sons des lettres</h2><p><b>À faire si possible avant le jour 1.</b> La voix du téléphone ne sait pas bien prononcer un son isolé. Sans enregistrement, elle dit un mot repère (« sun » pour s). Enregistrez le son pur, sans « euh » à la fin : « sss », « mmm », et non « ess », « emm ». Pour le « o » anglais, pensez au début de « octopus ».</p>
  ${Object.keys(SOUNDS).map(g => `<div class="sound"><b style="font-size:24px;min-width:44px">${g}</b><span>${SOUNDS[g][1]} ${SOUNDS[g][0]}</span><span><button class="small" data-play="${g}">🔊</button> <button class="small" data-rec="${g}">🎙️ ${have.has(g) ? 'Refaire ✅' : 'Enregistrer'}</button></span></div>`).join('')}</div>
  <div class="card"><h2>🗓️ Programme des 3 semaines</h2>${PROGRAM.map((d, i) => `<p><b>Jour ${i + 1}</b> ${state.done[i] ? '✅ ' + state.done[i] : ''}<br>Lecture : ${d.new.length ? 'sons ' + d.new.join(', ') : 'révision'} (${d.words.map(w => w[0]).join(', ')})<br>Anglais : ${d.english.fr}<br>Mots du jour : ${d.daily.map(w => w[0]).join(', ')}</p>`).join('')}</div>
  ${notesCard()}
  ${memoryCard()}
  <div class="card"><h2>📈 Niveaux</h2><p>Sur les ${WINDOW} dernières réponses : ${UP} justes du premier coup font monter d'un niveau, ${DOWN} ou moins font redescendre. Vous pouvez aussi choisir le niveau.</p>
  ${Object.entries(AREAS).map(([a, t]) => { const h = state.hist?.[a] || []; return `<div class="sound"><span><b>${t}</b><br>${h.length ? `${h.reduce((x, y) => x + y, 0)} justes sur ${h.length}` : 'pas encore de réponses'}</span><select data-level="${a}">${[1, 2, 3, 4].map(n => `<option value="${n}" ${lvl(a) === n ? 'selected' : ''}>Niveau ${n}</option>`).join('')}</select></div>`; }).join('')}</div>
  <div class="card"><h2>⚽ Reading School</h2><p>${Object.keys(state.school || {}).filter(k => /^\d+$/.test(k)).length} leçons terminées sur ${LESSONS.length}. Asseyez-vous à côté de lui pendant le livre et écoutez-le lire.</p>
  <p>Autres livres gratuits, à ouvrir vous-même : <a href="https://gozzie.com.au/home" target="_blank" rel="noopener">Gozzie's Soccer Readers</a> (football) et <a href="https://www.bookbotkids.com/books/free/sports/" target="_blank" rel="noopener">Bookbot, livres de sport</a>.</p></div>
  <div class="card"><h2>✨ Mises à jour</h2><div id="upd"></div></div>
  <div class="card"><h2>⚙️ Réglages</h2><p>Valider le jour ${nextDay() + 1} sans le jouer, ou tout recommencer.</p><div class="row"><button class="small" id="unlock">Passer ce jour</button><button class="small" id="reset">Recommencer à zéro</button></div></div></div>`;
  $('#back').onclick = home;
  app.querySelectorAll('[data-level]').forEach(x => x.onchange = () => { (state.levels ||= {})[x.dataset.level] = +x.value; (state.hist ||= {})[x.dataset.level] = []; save(); });
  $('#voice').onchange = e => { state.voice = e.target.value; save(); pickVoice(); };
  $('#speed').onchange = e => { state.speed = +e.target.value; save(); };
  $('#test').onclick = () => say('Hello! The duck is on the rock. Ship, chip, thumb, three.');
  $('#testfr')?.addEventListener('click', () => sayFr('Bonjour ! Le chat est sur le tapis. Touche un mot, et je te le dis en français.'));
  $('#time').onchange = e => { state.time = e.target.value || '17:30'; save(); };
  $('#ics').onclick = calendar;
  $('#export').onclick = exportData;
  updateCard().then(html => { const u = $('#upd'); if (!u) return; u.innerHTML = html;
    $('#check')?.addEventListener('click', e => checkUpdates(e.target)); });
  $('#import').onchange = e => e.target.files[0] && importData(e.target.files[0]);
  app.querySelectorAll('[data-play]').forEach(b => b.onclick = () => playSound(b.dataset.play));
  app.querySelectorAll('[data-rec]').forEach(b => b.onclick = () => record(b.dataset.rec, b));
  $('#unlock').onclick = () => { state.done[nextDay()] = 'passé'; state.step = null; state.spent = 0; save(); parents(); };
  $('#reset').onclick = () => { if (confirm('Effacer toute la progression ?')) { Object.assign(state, fresh()); save(); parents(); } };
}

// Sur la tablette, les fichiers sont dans l'application : pas besoin du service hors ligne.
if ('serviceWorker' in navigator && !NATIVE) navigator.serviceWorker.register('sw.js').catch(() => {});
home();
