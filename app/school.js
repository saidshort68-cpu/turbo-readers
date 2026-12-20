/* ---------- Reading School : 10 leçons et 10 petits livres de football ----------
   Phonique systématique : chaque livre n'emploie que les sons déjà appris, plus quelques mots-outils. */
// s : sons nouveaux · w : mots à assembler · t : mots-outils · pages : [phrase, dessin] · q : [question, bonne, mauvaises]
const LESSONS = [
 { title:'Nat and Pip', s:['s','a','t','p','i','n'], w:'sat:🪑|pin:📌|tin:🥫|nap:😴|pan:🍳|tap:🚰', t:['a','the','is','and'],
   pages:[['Nat is in.','👦'],['Pip is in.','👧'],['Nat taps the tin.','🥫'],['Pip sits.','🪑'],['Nat and Pip nap.','😴']], q:['Who taps the tin?','👦','👧','🐶'] },
 { title:'Sam and the Ball', s:['m','d','g','o'], w:'dog:🐶|pig:🐷|mop:🧹|dad:👨|map:🗺️|top:🔝', t:['to','go','I','my','ball'],
   pages:[['I am Sam.','👦'],['I got a ball.','⚽'],['Dad and I go to a spot.','👨‍👦'],['Tap, tap, tap the ball.','🦶'],['Stop! A dog got the ball.','🐶']], q:['Who got the ball?','🐶','👨','🐷'] },
 { title:'The Kit', s:['c','k','ck','e'], w:'cap:🧢|kit:👕|sock:🧦|net:🥅|pen:🖊️|ten:🔟', t:['he','no','me','of'],
   pages:[['Sam gets a kit.','👕'],['He packs a cap and socks.','🧦'],['Ken is in the net.','🥅'],['Sam can kick.','🦶'],['Ken can not stop it!','⚽']], q:['Who is in the net?','🧤','🐶','👨'] },
 { title:'Run, Sam, Run', s:['u','r'], w:'run:🏃|sun:☀️|cup:🏆|mud:🟤|rug:🟥|duck:🦆', t:['we','she','ball','said'],
   pages:[['We run in the sun.','☀️'],['Pam runs and Sam runs.','🏃'],['"Kick it to me!" said Pam.','👧'],['Sam trips in the mud.','🟤'],['Pam gets the ball and scores a point.','⚽']], tx:['scores','point'], q:['Where does Sam trip?','🟤','🥅','🏫'] },
 { title:'The Big Match', s:['h','b','f','ff','l','ll','ss'], w:'bus:🚌|hat:🎩|leg:🦵|fan:🪭|bell:🔔|hill:⛰️', t:['the','we','be','are','into','her'],
   pages:[['It is the big match.','🏟️'],['The fans are on the bus.','🚌'],['Bess has the ball.','⚽'],['She can pass to Sam.','🤝'],['Sam hits it into the net. Goal!','🥅']], tx:['goal'], q:['What does Sam hit the ball into?','🥅','🚌','🎩'] },
 { title:'Jon in Goal', s:['j','v','w','x','y','z','zz','qu'], w:'jet:✈️|van:🚐|web:🕸️|box:📦|six:6️⃣|win:🥇', t:['you','they','all','goal','saw'],
   pages:[['Jon is in goal.','🧤'],['Jon has big red gloves.','🧤'],['The fans yell, "Win, win, win!"','📣'],['Jon jumps and grabs the ball.','🙌'],['"Yes!" they all yell. "Jon is quick!"','🎉']], tx:['gloves'], q:['What has Jon got on?','🧤','🎩','🥾'] },
 { title:'The Lost Boot', s:['sh','ch','th'], w:'ship:🚢|shop:🏪|fish:🐟|chip:🍟|bath:🛁|bench:🪑', t:['where','there','no','my','boot','looks','for'],
   pages:[['"Where is my boot?" said Max.','🥾'],['Max looks in the shed.','🛖'],['Max looks on the bench.','🪑'],['A pup is chewing it under the bench!','🐶'],['Max gets his boot and rushes to the match.','🏃']], tx:['chewing','under','his','match','shed'], q:['Who had the boot?','🐶','🐱','👦'] },
 { title:'The Wet Pitch', s:['ng','ee','oo'], w:'ring:💍|king:🤴|tree:🌳|feet:🦶|moon:🌙|boot:🥾', t:['the','of','goal','was','water','down'],
   pages:[['The pitch was wet.','🌧️'],['Lee stood in a pool of water.','💦'],['His feet slid. Zoom! Down he went.','🛝'],['But he still got the ball.','⚽'],['He booted it in. The team sang a song!','🎤']], tx:['his','team'], q:['What did the team do?','🎤','😴','🍳'] },
 { title:'The Coach', s:['ai','oa','ar','or'], w:'train:🚆|rain:🌧️|goat:🐐|coat:🧥|car:🚗|corn:🌽', t:['they','said','our','you','was','so'],
   pages:[['Our coach has a car.','🚗'],['She drives us to train in the rain.','🌧️'],['"Put on a coat," said the coach.','🧥'],['We train hard for the cup.','💪'],['A goat ran on to the pitch and ate the flag!','🐐']], tx:['drives','put','ate'], q:['What did the goat eat?','🚩','⚽','🧥'] },
 { title:'The Cup Final', s:['ou','ow','ay','ea'], w:'house:🏠|cloud:☁️|cow:🐄|crown:👑|hay:🌾|leaf:🍃', t:['one','two','all','was','goal','said','you','are','our','the'],
   pages:[['Today is the cup final.','🏆'],['The crowd is very loud.','📣'],['It is one all. There is one minute left.','⏱️'],['Sam gets the ball and runs down the pitch.','🏃'],['He shoots. The ball flies past the keeper.','⚽'],['Goal! Our team are the champions!','🏆'],['"You can read," said the coach. "You are a star!"','⭐']], tx:['very','there','minute','keeper','champions','read','coach','flies','final','today'], q:['What did the team win?','🏆','🍌','🚗'] }
].map(x => ({ ...x, w:x.w.split('|').map(p => p.split(':')) }));

const school = () => (state.school ||= {});
const lessonSounds = i => LESSONS.slice(0, i + 1).flatMap(x => x.s);
const clean = w => w.toLowerCase().replace(/[^a-z]/g, '');

let lessonAfter = null; // suite à lancer quand la leçon fait partie du programme du jour
function schoolView() {
  stopTimers(); running = false; lessonAfter = null;
  const done = school(), next = LESSONS.findIndex((_, i) => !done[i]);
  app.innerHTML = `<div class="row"><button class="small" id="back">🏠</button></div><h2>⚽ Reading School</h2>
  <div class="card center"><p>One lesson a day. New sounds and words, then a football book!</p><div class="menu">${LESSONS.map((l, i) => `<button data-l="${i}" ${i === next || done[i] || next < 0 ? '' : 'disabled'}><span>${done[i] ? '🏆' : i === next ? '⚽' : '🔒'}</span>${i + 1}. ${l.title}</button>`).join('')}</div></div>
  <div class="card center"><h2>📚 My Books</h2><div class="menu">${LESSONS.map((l, i) => done[i] ? `<button data-b="${i}"><span>📕</span>${l.title}</button>` : '').join('') || '<p>Finish a lesson to get your first book.</p>'}</div></div>`;
  $('#back').onclick = home;
  app.querySelectorAll('[data-l]').forEach(b => b.onclick = () => lessonStart(+b.dataset.l));
  app.querySelectorAll('[data-b]').forEach(b => b.onclick = () => bookPage(+b.dataset.b, 0, 1, true));
  scrollTo(0, 0);
}
function page(label, html) {
  stopTimers(); slipped = false;
  app.innerHTML = `<div class="row"><button class="small" id="back">⬅</button></div><h2>${label}</h2>${html}`;
  $('#back').onclick = () => lessonAfter ? dayView(dayIndex) : schoolView(); scrollTo(0, 0);
}
function splitWith(word, sounds) {
  const known = new Set(sounds), out = [];
  for (let k = 0; k < word.length;) {
    const two = word.slice(k, k + 2);
    if (two.length === 2 && known.has(two)) { out.push(two); k += 2; } else out.push(word[k++]);
  }
  return out;
}
// 4. Le livre : lu deux fois, la relecture aide à lire plus vite
function bookPage(i, n, time, free) {
  const L = LESSONS[i], [text, pic] = L.pages[n], sounds = lessonSounds(i), tricky = L.t.concat(L.tx || []).map(clean);
  page(`📕 ${L.title} · ${n + 1} / ${L.pages.length}`, `<div class="card center story"><div style="font-size:90px">${pic}</div>
  <div class="bookline">${text.split(' ').map(w => `<button class="${tricky.includes(clean(w)) ? 'tricky' : ''}">${w}</button>`).join(' ')}</div>
  <p id="hint">${time === 1 ? 'Read it by yourself. Tap a word if you need help.' : 'Read it again, a bit faster!'}</p>
  <div class="row"><button class="big" id="ok">I read it ▶</button></div></div>`);
  app.querySelectorAll('.bookline button').forEach(b => b.onclick = () => {
    const w = clean(b.textContent), parts = tricky.includes(w) ? [w] : splitWith(w, sounds);
    $('#hint').textContent = parts.join(' · '); say(w, .6);
  });
  $('#ok').onclick = () => {
    if (n + 1 < L.pages.length) return bookPage(i, n + 1, time, free);
    if (!free && time === 1) return bookPage(i, 0, 2, free);
    free ? schoolView() : lessonQuestion(i);
  };
}
function lessonQuestion(i) {
  const [q, good, ...wrong] = LESSONS[i].q;
  page('⭐ One question', `<div class="card center"><h2>${q}</h2><div class="choices"></div></div>`);
  say(q);
  choices([good, ...wrong], good, o => o, () => {
    school()[i] ||= today(); save(); confetti(40); say('Well done! You read a whole book!');
    later(() => lessonAfter ? lessonAfter() : page('🏆 Book finished!', `<div class="card center"><div class="huge">📕</div><p>"${LESSONS[i].title}" is in My Books. Read it to your family!</p></div>`), 1200);
  });
}
