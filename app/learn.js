/* ---------- Apprendre, puis retenir ----------
   Chaque nouveauté passe par trois moments :
   1. 👀 Look : on montre et on fait entendre, sans rien demander.
   2. ✋ Try : un exercice très simple (2 choix), avec de l'aide dès la première erreur.
   3. 🧠 Remember : l'exercice de mémoire, qui compte.
   Ensuite, la révision espacée (comme Anki) fait revenir chaque élément juste avant qu'il soit oublié :
   après 1 jour, 3 jours, puis des intervalles de plus en plus longs. Une erreur le fait revenir tout de suite. */

/* ---------- Révision espacée ---------- */
const DAY_MS = 864e5;
const dayNo = (s = today()) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / DAY_MS;
const cards = () => (state.srs ||= {});
const cardId = it => it.k + ':' + it.v;
const KIND_PART = { s:'r', w:'r', t:'r', e:'e', d:'e' };
const KIND_NAME = { s:'Sounds', w:'Words I can read', t:'Tricky words', e:'English words', d:'Everyday words' };
const STRONG = 7; // jours : au-delà, l'élément est considéré comme bien su

// Note une réponse : juste du premier coup = l'intervalle grandit ; erreur = on recommence à zéro.
function grade(it, ok) {
  const now = dayNo(), id = cardId(it);
  const c = cards()[id] ||= { k:it.k, v:it.v, e:it.e || '', due:now, ivl:0, ease:2.5, reps:0, lapses:0 };
  if (ok) {
    c.ivl = c.reps === 0 ? 1 : c.reps === 1 ? 3 : Math.max(c.ivl + 1, Math.round(c.ivl * c.ease));
    c.reps++;
  } else {
    if (c.reps) c.lapses++;
    c.reps = 0; c.ivl = 0; c.ease = Math.max(1.3, c.ease - .2);
  }
  c.due = now + c.ivl; c.last = now; save();
}
// Une erreur dans un jeu fait revenir l'élément dès demain.
function touched(it, ok) {
  const c = cards()[cardId(it)];
  if (c && !ok) { c.due = Math.min(c.due, dayNo() + 1); save(); }
}
const dueCards = part => Object.values(cards()).filter(c => KIND_PART[c.k] === part && c.due <= dayNo());
function dueFor(part, max = 15) {
  return dueCards(part).sort((a, b) => a.due - b.due || b.lapses - a.lapses).slice(0, max).map(c => ({ k:c.k, v:c.v, e:c.e }));
}
const learned = () => Object.values(cards()).filter(c => c.reps > 0 || c.lapses > 0 || c.ivl > 0).length;

/* ---------- Ce qu'on apprend chaque jour ---------- */
const ITEM = (k, v, e) => ({ k, v, e });
// Jours 1 à 10 : la leçon de Reading School. Ensuite : le programme du jour.
function itemsOfDay(d, part) {
  if (part === 'e') {
    const P = PROGRAM[d];
    return [...P.daily.map(([w, e]) => ITEM('d', w, e)), ...P.english.words.map(([w, e]) => ITEM('e', w, e))];
  }
  const L = d < LESSONS.length ? LESSONS[d] : null, P = PROGRAM[d];
  const S = L ? L.s : P.new, W = L ? L.w : P.words, T = L ? L.t : P.tricky;
  return [...S.map(g => ITEM('s', g, SOUNDS[g]?.[1])), ...W.map(([w, e]) => ITEM('w', w, e)), ...T.map(t => ITEM('t', t))];
}
const known = it => cards()[cardId(it)] || (it.k === 'e' && cards()['d:' + it.v]) || (it.k === 'd' && cards()['e:' + it.v]);
const newItems = (d, part) => itemsOfDay(d, part).filter((it, i, a) => !known(it) && a.findIndex(x => cardId(x) === cardId(it)) === i);
// Données d'une version précédente : ce qui a déjà été vu entre dans la révision, étalé sur une semaine.
function seedCards(s) {
  const srs = s.srs ||= {}, now = dayNo(), days = new Set([...Object.keys(s.done || {}), ...Object.keys(s.school || {}).filter(k => /^\d+$/.test(k))]);
  const half = Object.keys(s.parts || {}).filter(d => !days.has(d));
  let n = 0;
  [...days, ...half].map(Number).filter(d => d < PROGRAM.length).sort((a, b) => a - b).forEach(d => ['r', 'e'].filter(p => days.has(String(d)) || s.parts[d][p]).forEach(p => itemsOfDay(d, p).forEach(it => {
    const id = cardId(it);
    if (!srs[id]) srs[id] = { k:it.k, v:it.v, e:it.e || '', due:now + (n++ % 7), ivl:1, ease:2.5, reps:1, lapses:0 };
  })));
}

/* ---------- La file d'exercices (apprentissage ou révision) ---------- */
let Q = null;
const groupsOf = (list, size) => { const n = Math.ceil(list.length / size), per = Math.ceil(list.length / n); return Array.from({ length:n }, (_, i) => list.slice(i * per, i * per + per)); };
// Par petits groupes : on regarde 3 ou 4 nouveautés, on les essaie, puis on s'en souvient.
function learnSteps(items) {
  const steps = [];
  ['s', 'w', 't', 'd', 'e'].forEach(k => {
    const list = items.filter(x => x.k === k);
    if (list.length) groupsOf(list, k === 's' || k === 't' ? 3 : 4).forEach(g => steps.push(...g.map(it => ['look', it]), ...shuffle(g).map(it => ['try', it]), ...shuffle(g).map(it => ['play', it])));
  });
  return steps;
}
function runQueue(steps, after, mode, title) {
  Q = { steps, i:0, after, mode, title, again:new Set() };
  nextQ();
}
function nextQ() {
  if (!Q) return;
  progress();
  if (Q.i >= Q.steps.length) { const f = Q.after; Q = null; return f(); }
  const [phase, it] = Q.steps[Q.i], q = Q;
  EX[phase](it, ok => {
    if (q !== Q) return;
    if (phase === 'play') {
      // Leçon refaite pour s'entraîner : elle ne rallonge pas les intervalles de révision.
      Q.mode === 'practice' ? touched(it, ok) : grade(it, ok);
      // Raté : il revient un peu plus loin dans la même séance (une seule fois).
      if (!ok && !Q.again.has(cardId(it))) { Q.again.add(cardId(it)); Q.steps.splice(Math.min(Q.i + 4, Q.steps.length), 0, ['play', it]); }
    }
    Q.i++; nextQ();
  });
}

/* ---------- Les écrans ---------- */
const PHASES = [['look', '👀', 'Look'], ['try', '✋', 'Try'], ['play', '🧠', 'Remember']];
function show(phase, html) {
  const strip = Q?.mode === 'review' || Q?.mode === 'practice'
    ? `<div class="phases"><span class="on">🔁 Review</span></div>`
    : `<div class="phases">${PHASES.map(([p, i, t]) => `<span class="${p === phase ? 'on' : ''}">${i} ${t}</span>`).join('<i>›</i>')}</div>`;
  const count = Q ? `<p class="count">${Math.min(Q.i + 1, Q.steps.length)} / ${Q.steps.length}</p>` : '';
  frame(strip + html + count, Q?.title);
}
const lit = b => { if (!b) return; b.classList.remove('lit'); void b.offsetWidth; b.classList.add('lit'); };
const SAME = [['c', 'k', 'ck'], ['f', 'ff'], ['l', 'll'], ['s', 'ss'], ['z', 'zz'], ['ai', 'ay'], ['ou', 'ow'], ['ee', 'ea']];
const sameSound = (a, b) => a === b || SAME.some(g => g.includes(a) && g.includes(b));
function poolOf(k) {
  if (k === 's') return Object.keys(SOUNDS).map(g => ITEM('s', g, SOUNDS[g][1]));
  if (k === 'w') return [...LESSONS.flatMap(x => x.w), ...PROGRAM.flatMap(x => x.words)].map(([w, e]) => ITEM('w', w, e));
  if (k === 't') return [...new Set([...LESSONS.flatMap(x => x.t), ...PROGRAM.flatMap(x => x.tricky)])].map(t => ITEM('t', t));
  return PROGRAM.flatMap(x => [...x.english.words, ...x.daily]).map(([w, e]) => ITEM(k, w, e));
}
// Mauvaises réponses : jamais la même image, jamais un son jumeau. "far" = très différentes (pour Try).
function wrongOnes(it, n, far) {
  const seen = new Set([it.v.toLowerCase(), it.e]);
  return shuffle(poolOf(it.k)).filter(x => {
    if (seen.has(x.v.toLowerCase()) || (x.e && seen.has(x.e))) return false;
    if (it.k === 's' && (sameSound(x.v, it.v) || (far && [...x.v].some(c => it.v.includes(c))))) return false;
    if (far && it.k !== 's' && x.v[0] === it.v[0]) return false;
    seen.add(x.v.toLowerCase()); if (x.e) seen.add(x.e); return true;
  }).slice(0, n);
}
const hearIt = it => it.k === 's' ? playSound(it.v) : say(it.v, .7);
const knownSounds = () => [...new Set([...Object.values(cards()).filter(c => c.k === 's').map(c => c.v), ...lessonSounds(Math.min(dayIndex ?? 0, LESSONS.length - 1)), ...soundsUpTo(dayIndex ?? 0)])];
const tilesOf = w => splitWith(w.toLowerCase(), knownSounds()).map(p => `<button class="tile">${p}</button>`).join('');
function bindTiles(word) {
  const parts = splitWith(word.toLowerCase(), knownSounds());
  app.querySelectorAll('.letters .tile').forEach((t, i) => t.onclick = () => { lit(t); if (SOUNDS[parts[i]]) playSound(parts[i]); });
  return parts;
}
const nextBtn = (label = 'Next ▶') => `<div class="row"><button class="blue" id="hear">🔁 Again</button><button class="big" id="ok">${label}</button></div>`;
function ready(next, wait) {
  const ok = $('#ok'); ok.disabled = true;
  later(() => { ok.disabled = false; ok.classList.add('pulse'); }, wait);
  ok.onclick = () => { reward(false); next(); };
}

const EX = {
  // 👀 Découvrir : on montre, on fait entendre, l'enfant répète.
  look(it, next) {
    if (it.k === 's') {
      const [w, e] = SOUNDS[it.v];
      show('look', `<div class="card center"><p>👀 Look and listen. A new sound!</p>
      <div class="letters"><button class="tile" id="g">${it.v}</button></div><div class="huge">${e}</div>
      <div class="word">${w.replace(it.v, `<mark>${it.v}</mark>`)}</div><p class="say">🗣️ Your turn: say the sound!</p>${nextBtn('I said it ▶')}</div>`);
      const play = () => { lit($('#g')); playSound(it.v); later(() => say(w, .7), 1200); later(() => { lit($('#g')); playSound(it.v); }, 2500); };
      $('#g').onclick = () => { lit($('#g')); playSound(it.v); };
      $('#hear').onclick = play; thenSay(play); ready(next, 3200);
    } else if (it.k === 'w') {
      show('look', `<div class="card center"><p>👀 Watch the sounds join to make a word.</p>
      <div class="letters" id="tiles">${tilesOf(it.v)}</div><div class="huge reveal" id="pic">${it.e}</div>${nextBtn()}</div>`);
      const parts = bindTiles(it.v);
      const play = () => {
        const box = $('#tiles'), tiles = [...box.children]; box.classList.remove('join'); $('#pic').classList.remove('on');
        tiles.forEach((t, i) => later(() => { lit(t); if (SOUNDS[parts[i]]) playSound(parts[i]); }, i * 1100));
        later(() => { box.classList.add('join'); say(it.v, .6); $('#pic').classList.add('on'); }, parts.length * 1100 + 200);
        later(() => say(it.v, .8), parts.length * 1100 + 1900);
      };
      $('#hear').onclick = play; thenSay(play); ready(next, parts.length * 1100 + 2200);
    } else if (it.k === 't') {
      show('look', `<div class="card center"><p>👀 A tricky word. You can't sound it out: look at it and remember it!</p>
      <div class="word flash">${it.v}</div><p class="say">🗣️ Say it three times!</p>${nextBtn()}</div>`);
      const play = () => { say(it.v, .6); later(() => say(it.v, .8), 1500); };
      $('#hear').onclick = play; thenSay(play); ready(next, 2600);
    } else {
      show('look', `<div class="card center"><p>👀 Look and listen. A new word!</p>
      <button class="pic daily solo" id="pic">${it.e}<span>${it.v}</span></button><p class="say">🗣️ Say it with me!</p>${nextBtn()}</div>`);
      const play = () => { lit($('#pic')); say(it.v, .7); later(() => { lit($('#pic')); say(it.v, .7); }, 1800); };
      $('#pic').onclick = () => { lit($('#pic')); say(it.v, .7); };
      $('#hear').onclick = play; thenSay(play); ready(next, 3000);
    }
  },
  // ✋ Essayer : deux choix très différents, aide dès la première erreur.
  try(it, next) {
    const opts = { quiz:false, hintAfter:1 }, done = () => later(next, 1300);
    if (it.k === 's') {
      show('try', `<div class="card center"><p>✋ Listen. Which one makes this sound?</p><div class="row"><button class="blue" id="hear">🔊 Listen</button></div><div class="choices two"></div></div>`);
      $('#hear').onclick = () => playSound(it.v); thenSay(() => playSound(it.v));
      choices([it, ...wrongOnes(it, 1, true)], it, o => `<span class="glyph">${o.v}</span>`, () => { playSound(it.v); done(); }, opts);
    } else if (it.k === 'w') {
      show('try', `<div class="card center"><p>✋ Tap the sounds. Which picture is it?</p><div class="letters">${tilesOf(it.v)}</div><div class="choices two"></div></div>`);
      bindTiles(it.v);
      choices([it, ...wrongOnes(it, 1, true)], it, o => o.e, () => { say(it.v); done(); }, opts);
    } else if (it.k === 't') {
      show('try', `<div class="card center"><p>✋ Listen. Which word is it?</p><div class="row"><button class="blue" id="hear">🔊 Listen</button></div><div class="choices two"></div></div>`);
      $('#hear').onclick = () => say(it.v, .7); thenSay(() => say(it.v, .7));
      choices([it, ...wrongOnes(it, 1, true)], it, o => `<span class="glyph">${o.v}</span>`, () => { say(it.v); done(); }, opts);
    } else {
      show('try', `<div class="card center"><p>✋ Listen. Which picture is it?</p><div class="row"><button class="blue" id="hear">🔊 Listen</button></div><div class="choices two"></div></div>`);
      $('#hear').onclick = () => say(it.v, .7); thenSay(() => say(it.v, .7));
      choices([it, ...wrongOnes(it, 1, true)], it, o => o.e, () => { say(it.v); done(); }, opts);
    }
  },
  // 🧠 Se souvenir : plus de choix, pas d'aide avant deux erreurs. Le résultat règle la prochaine révision.
  play(it, done) {
    const c = cards()[cardId(it)], n = Math.min(3, 1 + lvl(KIND_PART[it.k])), end = first => later(() => done(first), 1300);
    const flip = c && c.reps > 0 && Math.random() < .5;
    if (it.k === 's' && flip) {
      show('play', `<div class="card center"><p>🧠 Which picture has this sound?</p><div class="letters"><button class="tile" id="g">${it.v}</button></div><div class="choices"></div></div>`);
      $('#g').onclick = () => playSound(it.v);
      const wrong = wrongOnes(it, 6).filter(x => !SOUNDS[x.v][0].includes(it.v)).slice(0, n);
      choices([it, ...wrong], it, o => o.e, first => { say(SOUNDS[it.v][0]); end(first); });
    } else if (it.k === 's') {
      show('play', `<div class="card center"><p>🧠 Listen. Which letters make this sound?</p><div class="row"><button class="blue" id="hear">🔊 Listen</button></div><div class="choices"></div></div>`);
      $('#hear').onclick = () => playSound(it.v); thenSay(() => playSound(it.v));
      choices([it, ...wrongOnes(it, n)], it, o => `<span class="glyph">${o.v}</span>`, first => { playSound(it.v); end(first); });
    } else if (it.k === 'w') {
      show('play', `<div class="card center"><p>🧠 Read the word. Which picture is it?</p><div class="letters">${tilesOf(it.v)}</div><div class="choices"></div></div>`);
      bindTiles(it.v);
      choices([it, ...wrongOnes(it, n)], it, o => o.e, first => { say(it.v); end(first); });
    } else if (it.k === 't') {
      show('play', `<div class="card center"><p>🧠 Listen. Find the word.</p><div class="row"><button class="blue" id="hear">🔊 Listen</button></div><div class="choices"></div></div>`);
      $('#hear').onclick = () => say(it.v, .7); thenSay(() => say(it.v, .7));
      choices([it, ...wrongOnes(it, n)], it, o => `<span class="glyph">${o.v}</span>`, first => { say(it.v); end(first); });
    } else if (flip) {
      // Rappel actif, comme une carte Anki : il dit le mot, puis vérifie.
      show('play', `<div class="card center"><p>🧠 What is this in English? Say it out loud!</p><div class="huge">${it.e}</div><div class="word" id="answer">❓</div>
      <div class="row" id="act"><button class="big" id="check">🔊 Check</button></div></div>`);
      $('#check').onclick = () => {
        $('#answer').textContent = it.v; say(it.v, .7);
        $('#act').innerHTML = '<button class="blue" id="yes">😀 I knew it!</button><button id="no">🤔 Not yet</button>';
        $('#yes').onclick = () => { reward(false); end(true); };
        $('#no').onclick = () => { say(it.v, .7); end(false); };
      };
    } else {
      show('play', `<div class="card center"><p>🧠 Listen. Which picture is it?</p><div class="row"><button class="blue" id="hear">🔊 Listen</button></div><div class="choices"></div></div>`);
      $('#hear').onclick = () => say(it.v, .7); thenSay(() => say(it.v, .7));
      choices([it, ...wrongOnes(it, n)], it, o => o.e, first => { say(it.v); end(first); });
    }
  }
};

/* ---------- Étapes du programme ---------- */
function reviewGame() {
  const part = STEPS[state.step].part;
  runQueue(dueFor(part).map(it => ['play', it]), finishStep, 'review', `${AREAS[part]} · 🔁 Review`);
}
function learnGame() {
  const d = dayIndex, part = STEPS[state.step].part, items = newItems(d, part);
  const book = part === 'r' && d < LESSONS.length && !partsOf(d).lesson;
  const after = book ? () => { lessonAfter = () => { partsOf(d).lesson = true; lessonAfter = null; save(); finishStep(); }; bookPage(d, 0, 1, false); } : finishStep;
  runQueue(learnSteps(items), after, 'learn', `${AREAS[part]} · 🌟 ${STEPS[state.step].name}`);
}
// Reading School en dehors du programme : les nouveautés de la leçon, puis le livre.
function lessonStart(i) {
  stopTimers(); running = false; lessonAfter = null; dayIndex = i;
  const items = itemsOfDay(i, 'r'), fresh = items.filter(x => !known(x));
  FS = { t:`⚽ ${LESSONS[i].title}`, ok:0, n:0, out:schoolView, again:() => lessonStart(i), extra:'<p>📕 Your book is in My Books. Read it to your family!</p>' };
  runQueue(fresh.length ? learnSteps(fresh) : shuffle(items).map(it => ['play', it]), () => bookPage(i, 0, 1, false), fresh.length ? 'learn' : 'practice', `⚽ ${LESSONS[i].title}`);
}

/* ---------- Ce que je sais : chaque élément appris, coloré selon sa solidité ---------- */
function knowView() {
  stopTimers(); running = false; Q = null;
  const all = Object.values(cards()), now = dayNo();
  const tag = c => c.due <= now ? 'due' : c.ivl >= STRONG ? 'strong' : 'grow';
  app.innerHTML = `<div class="row"><button class="small" id="back">🏠</button></div><h2>🧠 I Know</h2>
  <div class="card center"><p class="legend"><span class="k strong">🟢 I know it well</span> <span class="k grow">🟡 Getting there</span> <span class="k due">🔁 Review today</span></p></div>
  ${['s', 'w', 't', 'd', 'e'].map(k => { const list = all.filter(c => c.k === k); return list.length ? `<div class="card center"><h2>${KIND_NAME[k]} · ${list.length}</h2><div class="know">${list.map(c => `<button class="k ${tag(c)}" data-k="${k}" data-v="${c.v}">${c.e && k !== 's' ? `<em>${c.e}</em>` : ''}${c.v}</button>`).join('')}</div></div>` : ''; }).join('')
  || '<div class="card center"><div class="huge">🌱</div><p>Play Day 1 to fill your brain!</p></div>'}`;
  $('#back').onclick = home;
  app.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { lit(b); hearIt({ k:b.dataset.k, v:b.dataset.v }); });
  scrollTo(0, 0);
}
