// Programme de 21 jours. Format compact : "mot:emoji".
const pairs = s => s.split('|').map(x => { const i = x.lastIndexOf(':'); return [x.slice(0, i), x.slice(i + 1)]; });

// Mot repère pour chaque son (utilisé tant que le parent n'a pas enregistré sa voix).
const SOUNDS = {
  s:['sun','☀️'], a:['apple','🍎'], t:['taxi','🚕'], p:['pig','🐷'], i:['insect','🐞'], n:['net','🥅'],
  m:['moon','🌙'], d:['dog','🐶'], g:['goat','🐐'], o:['octopus','🐙'], c:['car','🚗'], k:['key','🔑'], e:['egg','🥚'],
  u:['umbrella','☂️'], r:['rocket','🚀'], h:['helmet','⛑️'], b:['ball','⚽'], f:['fish','🐟'], l:['leg','🦵'],
  j:['jet','✈️'], v:['van','🚐'], w:['wheel','🛞'], x:['box','📦'], y:['yo-yo','🪀'], z:['zebra','🦓'], qu:['queen','👑'],
  ck:['duck','🦆'], ff:['cliff','⛰️'], ll:['bell','🔔'], ss:['kiss','😘'], zz:['buzz','🐝'],
  sh:['ship','🚢'], ch:['chips','🍟'], th:['thumb','👍'], ng:['ring','💍'], ee:['tree','🌳'], oo:['moon','🌙'],
  ai:['train','🚆'], oa:['boat','⛵'], ar:['star','⭐'], or:['fork','🍴'], ou:['house','🏠'], ow:['cow','🐄'], ay:['play','🪁'], ea:['leaf','🍃']
};

// new : sons nouveaux · words : mots à assembler · tricky : mots-outils à reconnaître
// story : phrases à lire · q : [question, bonne réponse, mauvaise, mauvaise]
const READING = [
 {new:['s','a','t','p'], words:'sat:🪑|tap:🚰|pat:🤚', tricky:['a'], story:['Pat sat.','Tap, tap, tap.','Pat sat at a tap.'], q:['Where did Pat sit?','🚰','🌳','🚗']},
 {new:['i','n'], words:'pin:📌|tin:🥫|ant:🐜|nap:😴|pan:🍳|sit:🪑', tricky:['the','is'], story:['An ant is in the tin.','The ant sits.','The ant naps in the tin.'], q:['Who naps?','🐜','🐶','🐷']},
 {new:['m','d'], words:'map:🗺️|man:👨|dad:👨‍👦|mat:🟫|mad:😠', tricky:['I','my'], story:['My dad is a man.','Dad and I sit.','Dad and I tap the map.'], q:['What did they tap?','🗺️','🥫','📌']},
 {new:['g','o'], words:'dog:🐶|pig:🐷|pot:🍲|top:🔝|mop:🧹|dig:⛏️', tricky:['to','go'], story:['I got a dog.','My dog did not sit.','The dog digs and digs.'], q:['What did I get?','🐶','🐷','🐜']},
 {new:['c','k','e'], words:'cat:🐱|cap:🧢|kid:🧒|pen:🖊️|net:🥅|ten:🔟', tricky:['he','no'], story:['The kid has a cap.','He kicks to the net.','Ten in the net!'], q:['Where did it go?','🥅','🍲','🗺️'], tricky2:['has','kicks']},
 {new:['u','r','h'], words:'sun:☀️|run:🏃|hat:🎩|cup:🏆|hen:🐔|mud:🟤', tricky:['the','we'], story:['We run in the sun.','Ron is in the mud.','The kid gets the cup.'], q:['What does the kid get?','🏆','🎩','🐔']},
 {new:[], words:'cat:🐱|dog:🐶|sun:☀️|cup:🏆|map:🗺️|pig:🐷|net:🥅|hat:🎩', tricky:['the','my','I','we'], story:['My cat is on the mat.','The dog can run.','I can get the cup.','We nap in the sun.'], q:['Where is the cat?','🟫','🏆','🚰']},
 {new:['b','f','l'], words:'bus:🚌|bat:🦇|bed:🛏️|fan:🪭|leg:🦵|log:🪵', tricky:['she','of'], story:['The bus is big.','Ben gets on the bus.','He has a red bat.'], q:['What does Ben get on?','🚌','🛏️','🪵'], tricky2:['has']},
 {new:['j','v','w'], words:'van:🚐|jet:✈️|web:🕸️|jam:🍓|win:🥇|vet:🧑‍⚕️', tricky:['you','see'], story:['I see a jet.','The van is red.','We will win!'], q:['What is red?','🚐','✈️','🕸️'], tricky2:['will']},
 {new:['x','y','z','qu'], words:'box:📦|fox:🦊|six:6️⃣|yak:🐂|zip:🤐|quiz:❓', tricky:['are','be'], story:['A fox is in the box.','Six cups are on the bus.','Yes, you can zip the bag.'], q:['Who is in the box?','🦊','🐂','🐱']},
 {new:['ck'], words:'duck:🦆|sock:🧦|kick:🦵|rock:🪨|pack:🎒|lock:🔒', tricky:['the','said'], story:['Jack can kick the ball.','The duck sits on a rock.','"Quack!" said the duck.'], q:['Where is the duck?','🪨','🧦','🎒'], tricky2:['ball']},
 {new:['ff','ll','ss','zz'], words:'bell:🔔|hill:⛰️|doll:🪆|kiss:😘|buzz:🐝|puff:💨', tricky:['go','to'], story:['Bill runs up the hill.','The bell will ring.','Mum gets a kiss.'], q:['Where does Bill run?','⛰️','🔔','🪆'], tricky2:['ring']},
 {new:[], words:'fan:🪭|fin:🦈|pin:📌|pen:🖊️|pan:🍳|cap:🧢|cup:🏆|cat:🐱', tricky:['he','she','we'], story:['A man ran to the van.','He has a pen and a pan.','She has a cap and a cup.'], q:['What did the man run to?','🚐','🦈','🐱'], tricky2:['has']},
 {new:[], words:'bus:🚌|jet:✈️|van:🚐|duck:🦆|box:📦|bell:🔔|sock:🧦|win:🥇', tricky:['you','my','said'], story:['The big red bus is back.','Max and Jess sit on it.','"I will win," said Max.','"No, I will!" said Jess.'], q:['What colour is the bus?','🔴','🔵','🟢']},
 {new:['sh'], words:'ship:🚢|shop:🏪|fish:🐟|shed:🛖|dish:🍽️|shell:🐚', tricky:['we','for'], story:['We go to the shop.','I see a ship and a fish.','The fish is on a dish.'], q:['Where is the fish?','🍽️','🚢','🛖']},
 {new:['ch','th'], words:'chip:🍟|chin:🧔|bath:🛁|moth:🦋|chick:🐤|math:➕', tricky:['me','be'], story:['The chick is in the bath.','This moth is thin.','Chad has chips for me.'], q:['Who is in the bath?','🐤','🦋','🐟'], tricky2:['has','for']},
 {new:['ng'], words:'ring:💍|king:🤴|sing:🎤|wing:🪽|long:📏|bang:💥', tricky:['are','of'], story:['The king can sing.','He has a long red ring.','The ducks bang the bell with a wing.'], q:['Who can sing?','🤴','🦆','🧒'], tricky2:['has']},
 {new:['ee','oo'], words:'tree:🌳|bee:🐝|feet:🦶|moon:🌙|boot:🥾|pool:🏊', tricky:['the','you'], story:['I see a bee in the tree.','The moon is up.','We jump in the cool pool.'], q:['Where is the bee?','🌳','🌙','🥾']},
 {new:[], words:'flag:🚩|frog:🐸|drum:🥁|stop:🛑|swim:🏊|crab:🦀', tricky:['said','go'], story:['The flag drops and we go!','A frog sits on a drum.','"Stop!" said the crab.'], q:['Who said stop?','🦀','🐸','🚩']},
 {new:['ai','oa','ar'], words:'train:🚆|rain:🌧️|boat:⛵|goal:🥅|car:🚗|star:⭐', tricky:['my','to'], story:['My car can go far.','The train is in the rain.','I kick the ball. Goal!'], q:['Where is the train?','🌧️','⭐','⛵'], tricky2:['ball']},
 {new:[], words:'ship:🚢|train:🚆|car:🚗|goal:🥅|star:⭐|tree:🌳|king:🤴|frog:🐸', tricky:['the','you','we','said'], story:['It is the big match.','The team runs on the grass.','Sam kicks the ball to the goal.','Goal! We are the champions!','"You are a star," said the king.'], q:['What did Sam kick?','⚽','🚗','🐸'], tricky2:['ball','champions','match']}
];

// [titre anglais, titre français, mots, phrases]
const ENGLISH = [
 ['Vehicles','Les véhicules','car:🚗|bus:🚌|truck:🚚|train:🚆|plane:✈️|boat:⛵|bike:🚲|rocket:🚀','The car is fast.:🚗|I ride my bike.:🚲|The plane is in the sky.:✈️|The boat is on the water.:⛵|The rocket goes to space.:🚀'],
 ['Colours','Les couleurs','red:🔴|blue:🔵|green:🟢|yellow:🟡|orange:🟠|purple:🟣|black:⚫|white:⚪','The stop light is red.:🔴|The sky is blue.:🔵|The grass is green.:🟢|The sun is yellow.:🟡|The night is black.:⚫'],
 ['Numbers','Les nombres','one:1️⃣|two:2️⃣|three:3️⃣|four:4️⃣|five:5️⃣|six:6️⃣|eight:8️⃣|ten:🔟','A bike has two wheels.:2️⃣|A car has four wheels.:4️⃣|I have five fingers.:5️⃣|A spider has eight legs.:8️⃣|I have one nose.:1️⃣'],
 ['Sports','Les sports','football:⚽|basketball:🏀|tennis:🎾|swimming:🏊|skiing:⛷️|cycling:🚴|running:🏃|surfing:🏄','I can play football.:⚽|She is swimming in the pool.:🏊|He throws the basketball.:🏀|We go skiing in the snow.:⛷️|I hit the tennis ball.:🎾'],
 ['Actions','Les actions','run:🏃|jump:🤸|swim:🏊|climb:🧗|sleep:😴|eat:🍽️|read:📖|clap:👏','I can run very fast.:🏃|Can you jump high?:🤸|I read a book.:📖|We eat lunch together.:🍽️|The baby is sleeping.:😴'],
 ['Race car parts','La voiture de course','wheel:🛞|engine:⚙️|door:🚪|seat:💺|light:💡|key:🔑|fuel:⛽|helmet:⛑️','Put on your helmet.:⛑️|Turn the key.:🔑|The car needs fuel.:⛽|Close the door, please.:🚪|The wheel is round.:🛞'],
 null,
 ['My body','Mon corps','head:🙂|eye:👁️|ear:👂|nose:👃|mouth:👄|hand:✋|leg:🦵|foot:🦶','I kick with my foot.:🦶|I see with my eyes.:👁️|I hear with my ears.:👂|I wave my hand.:✋|I smell with my nose.:👃'],
 ['My family','Ma famille','mother:👩|father:👨|brother:👦|sister:👧|baby:👶|grandma:👵|grandpa:👴|family:👨‍👩‍👧‍👦','This is my mother.:👩|My father drives the car.:👨|My grandma makes a cake.:👵|The baby is very small.:👶|I love my family.:👨‍👩‍👧‍👦'],
 ['In town','En ville','house:🏠|school:🏫|hospital:🏥|park:🏞️|shop:🏪|stadium:🏟️|bank:🏦|station:🚉','I go to school.:🏫|The match is at the stadium.:🏟️|We play in the park.:🏞️|The train stops at the station.:🚉|I live in a house.:🏠'],
 ['Weather','La météo','sunny:☀️|rainy:🌧️|cloudy:☁️|snowy:❄️|windy:🌬️|stormy:⛈️|rainbow:🌈|hot:🥵','It is sunny today.:☀️|Take your umbrella, it is rainy.:🌧️|I can see a rainbow.:🌈|We make a snowman when it is snowy.:❄️|The wind blows my cap away.:🌬️'],
 ['Champion food','Le repas du champion','apple:🍎|banana:🍌|bread:🍞|milk:🥛|water:💧|egg:🥚|carrot:🥕|cheese:🧀','I drink water after sport.:💧|The banana is yellow.:🍌|I would like some bread, please.:🍞|A carrot is good for you.:🥕|I drink milk in the morning.:🥛'],
 ['Clothes and gear','Vêtements et équipement','shirt:👕|shorts:🩳|shoes:👟|socks:🧦|cap:🧢|gloves:🧤|coat:🧥|medal:🏅','I put on my shoes.:👟|The goalkeeper wears gloves.:🧤|My shirt has a number.:👕|It is cold, wear your coat.:🧥|The winner gets a medal.:🏅'],
 null,
 ['Animals','Les animaux','dog:🐶|cat:🐱|horse:🐴|lion:🦁|elephant:🐘|monkey:🐒|fish:🐟|bird:🐦','The horse can run fast.:🐴|The bird flies in the sky.:🐦|The monkey climbs the tree.:🐒|The elephant is very big.:🐘|The fish swims in the sea.:🐟'],
 ['Feelings','Les émotions','happy:😀|sad:😢|angry:😠|scared:😨|tired:🥱|surprised:😮|proud:😌|calm:🧘','I am happy when I win.:😀|He is sad because he lost.:😢|I am tired after the race.:🥱|She is proud of her medal.:😌|Take a deep breath and be calm.:🧘'],
 ['At school','À l\'école','book:📕|pencil:✏️|ruler:📏|bag:🎒|scissors:✂️|teacher:🧑‍🏫|clock:🕘|computer:💻','Open your book.:📕|My pencil is in my bag.:✏️|The teacher is kind.:🧑‍🏫|Look at the clock.:🕘|Cut the paper with scissors.:✂️'],
 ['My day','Ma journée','wake up:⏰|wash:🧼|brush teeth:🪥|get dressed:👕|breakfast:🥣|play:🪁|bath:🛁|bed:🛏️','I wake up in the morning.:⏰|I brush my teeth.:🪥|I eat my breakfast.:🥣|I take a bath at night.:🛁|Then I go to bed.:🛏️'],
 ['Opposites','Les contraires','fast:⚡|slow:🐢|big:🐘|small:🐭|hot:🔥|cold:🧊|up:⬆️|down:⬇️','The turtle is slow.:🐢|The mouse is small.:🐭|The ice is cold.:🧊|The rocket goes up.:⬆️|The fire is hot.:🔥'],
 ['Travel','Les voyages','map:🗺️|suitcase:🧳|beach:🏖️|mountain:⛰️|tent:⛺|island:🏝️|ticket:🎫|camera:📷','I pack my suitcase.:🧳|Show me your ticket, please.:🎫|We sleep in a tent.:⛺|I build a castle on the beach.:🏖️|Look at the map.:🗺️'],
 null
];

// Cinq mots de la vie quotidienne par jour.
const DAILY = [
 'bed:🛏️|pillow:🛌|soap:🧼|towel:🧖|toothbrush:🪥',
 'plate:🍽️|spoon:🥄|fork:🍴|knife:🔪|glass:🥛',
 'chair:🪑|door:🚪|window:🪟|lamp:💡|sofa:🛋️',
 'shoes:👟|socks:🧦|trousers:👖|shirt:👕|hat:👒',
 'apple:🍎|bread:🍞|water:💧|egg:🥚|rice:🍚',
 'book:📕|pencil:✏️|bag:🎒|paper:📄|scissors:✂️',
 'key:🔑|clock:🕘|phone:📱|television:📺|mirror:🪞',
 'toilet:🚽|bath:🛁|shower:🚿|sponge:🧽|comb:🪮',
 'banana:🍌|orange:🍊|strawberry:🍓|grapes:🍇|pear:🍐',
 'street:🛣️|traffic light:🚦|car:🚗|house:🏠|shop:🏪',
 'umbrella:☂️|coat:🧥|gloves:🧤|scarf:🧣|boots:🥾',
 'cheese:🧀|soup:🍲|salad:🥗|cake:🍰|juice:🧃',
 'ball:⚽|doll:🪆|kite:🪁|puzzle:🧩|teddy bear:🧸',
 'broom:🧹|bin:🗑️|basket:🧺|box:📦|candle:🕯️',
 'tree:🌳|flower:🌸|leaf:🍃|grass:🌱|stone:🪨',
 'hand:✋|foot:🦶|eye:👁️|ear:👂|tooth:🦷',
 'computer:💻|ruler:📏|crayon:🖍️|paintbrush:🖌️|globe:🌍',
 'sun:☀️|moon:🌙|star:⭐|cloud:☁️|snow:❄️',
 'doctor:🧑‍⚕️|teacher:🧑‍🏫|firefighter:🧑‍🚒|police officer:👮|cook:🧑‍🍳',
 'suitcase:🧳|ticket:🎫|map:🗺️|camera:📷|money:💶',
 'present:🎁|balloon:🎈|party:🎉|medal:🏅|friend:🧑‍🤝‍🧑',
].map(pairs);

// Vidéos des chaînes officielles, une rangée par rubrique : [identifiant, titre, chaîne]
const VIDEOS = [
 ['🔤 Letter sounds', [['K8Dh_cubb-4','Letter Sounds','Jack Hartmann'],['YUe2hoJ8CNU','Sound Exercise','Jack Hartmann'],['xIBjAWkPzNA','Stretchy the Snake','Jack Hartmann']]],
 ['🤝 Letter teams', [['FfxZVaPowWg','CH and SH','Alphablocks'],['xrO75zfW0HY','The sound SH','Jack Hartmann'],['9Jdjj-uet34','The sound CH','Jack Hartmann'],['NK8_Tvu6bJk','Digraphs','Jack Hartmann'],['5TilX5Lgn0k','Letter Blends','Alphablocks'],['RCCFqWV8S7E','Blends Song','Jack Hartmann'],['BxtUFEFkSas','Practising Blends','Alphablocks']]],
 ['🏠 Word families', [['VhGTmI8KO5E','Word Families','Jack Hartmann'],['ei3dsyr8A20','Family -an','Jack Hartmann'],['Xufm0Dr2JTs','Family -ig','Jack Hartmann'],['UQE4EUpED6s','Family -ut','Jack Hartmann'],['13clYehVJHo','Words with i','Jack Hartmann'],['FLfl_uY83Os','Words with u','Jack Hartmann']]],
 ['🎵 Learn English', [['BdrZWu2dZ4c','Driving In My Car','Super Simple Songs'],['aMTIm-D1l54','Red Yellow Green Blue','Super Simple Songs'],['E-A8iFEFMUE','I See Something Blue','Super Simple Songs'],['wCio_xVlgQ0','Brush Your Teeth','Super Simple Songs']]],
 ['📖 Stories', [['a3P5bX8gGYI','No Dogs!','British Council'],['Un4NWwcObRA','My Secret Team','British Council'],['GbzMC6qAzVU','Little Red Riding Hood','British Council'],['rKB1_wBueFM','Jack and the Beanstalk','British Council']]]
];
// Épisodes sans musique, lus lentement par la voix de l'appareil : [titre, dessin, phrases, question, bonne réponse, mauvaises]
const EPISODES = [["My Morning", "⏰", ["Hello! My name is Sam.", "I am seven.", "It is morning.", "I wake up.", "I wash my face.", "I brush my teeth.", "I put on my red shirt.", "I eat bread and an egg.", "I drink milk.", "Then I take my bag.", "I go to school with my dad.", "Goodbye!"], "What colour is the shirt?", "🔴", "🔵", "🟢"], ["The Big Race", "🏎️", ["Today is the big race.", "Lily has a blue car.", "Max has a green car.", "Ready, set, go!", "The green car is fast.", "But the green car stops.", "Max has no fuel.", "Lily stops too.", "She helps Max.", "Then they finish the race together.", "Everyone claps.", "Lily and Max are happy."], "What colour is Lily's car?", "🔵", "🔴", "🟡"], ["At the Farm", "🐄", ["We are at the farm.", "I see a big cow.", "The cow is brown.", "I see three little pigs.", "The pigs are in the mud.", "A duck swims in the pond.", "A horse eats grass.", "Where is the cat?", "The cat is on the roof.", "It is sleeping in the sun.", "I like the farm."], "Where is the cat?", "🏠", "🚗", "🌳"], ["The Lost Ball", "⚽", ["Tom has a new ball.", "He plays in the park.", "He kicks the ball very hard.", "The ball goes up.", "Oh no! Where is it?", "Tom looks under the bench.", "It is not there.", "He looks behind the tree.", "It is not there.", "A dog runs to Tom.", "The dog has the ball!", "Thank you, little dog!"], "Who has the ball?", "🐶", "🐱", "🐦"]];
// Podcasts (Apple Podcasts) : [numéro, titre, description]
const PODCASTS = [
 ['94571049','Storynory','Stories read aloud'],
 ['1039511252','Little Stories','Short, calm stories'],
 ['1246443751','Circle Round','Tales from around the world'],
 ['1103320303','But Why','Questions from curious kids']
];

// Associations de deux lettres : [lettres, famille|équipe|duo, mots]
const TEAMS = [
 ["at","family",pairs("cat:🐱|hat:🎩|bat:🦇|mat:🟫")],
 ["an","family",pairs("man:👨|pan:🍳|van:🚐|fan:🪭")],
 ["in","family",pairs("pin:📌|bin:🗑️|win:🥇|chin:🧔")],
 ["on","family",pairs("on:🔛|pond:🦆|blond:👱")],
 ["un","family",pairs("sun:☀️|run:🏃|bun:🍞|fun:🎉")],
 ["en","family",pairs("pen:🖊️|hen:🐔|ten:🔟|men:👬")],
 ["et","family",pairs("net:🥅|jet:✈️|vet:🧑‍⚕️|wet:💦")],
 ["ig","family",pairs("pig:🐷|dig:⛏️|big:🐘|wig:👩‍🦱")],
 ["op","family",pairs("mop:🧹|top:🔝|hop:🐇|stop:🛑")],
 ["ug","family",pairs("bug:🐛|mug:☕|rug:🟥|hug:🤗")],
 ["sh","team",pairs("ship:🚢|shop:🏪|fish:🐟|brush:🖌️")],
 ["ch","team",pairs("chip:🍟|chin:🧔|chick:🐤|bench:🪑")],
 ["th","team",pairs("bath:🛁|moth:🦋|thumb:👍|three:3️⃣")],
 ["ck","team",pairs("duck:🦆|sock:🧦|rock:🪨|lock:🔒")],
 ["ng","team",pairs("ring:💍|king:🤴|wing:🪽|swing:🛝")],
 ["ee","team",pairs("tree:🌳|bee:🐝|feet:🦶|sheep:🐑")],
 ["oo","team",pairs("moon:🌙|boot:🥾|spoon:🥄|pool:🏊")],
 ["ai","team",pairs("rain:🌧️|train:🚆|snail:🐌|mail:📬")],
 ["oa","team",pairs("boat:⛵|coat:🧥|goat:🐐|soap:🧼")],
 ["ar","team",pairs("car:🚗|star:⭐|shark:🦈|jar:🫙")],
 ["or","team",pairs("corn:🌽|fork:🍴|horse:🐴|storm:⛈️")],
 ["ou","team",pairs("house:🏠|mouse:🐭|cloud:☁️|mouth:👄")],
 ["ow","team",pairs("cow:🐄|owl:🦉|crown:👑|brown:🟤")],
 ["ay","team",pairs("play:🪁|hay:🌾|tray:🍱|crayon:🖍️")],
 ["ea","team",pairs("leaf:🍃|sea:🌊|tea:🍵|peach:🍑")],
 ["oi","team",pairs("coin:🪙|oil:🛢️|boil:♨️|point:👉")],
 ["oy","team",pairs("boy:👦|toy:🧸|joy:😄|oyster:🦪")],
 ["ir","team",pairs("bird:🐦|girl:👧|shirt:👕|circle:⭕")],
 ["bl","blend",pairs("blue:🔵|black:⚫|block:🧱|blanket:🛌")],
 ["fl","blend",pairs("flag:🚩|flower:🌸|fly:🪰|flame:🔥")],
 ["cr","blend",pairs("crab:🦀|crown:👑|cry:😢|crocodile:🐊")],
 ["dr","blend",pairs("drum:🥁|dress:👗|dragon:🐉|drop:💧")],
 ["fr","blend",pairs("frog:🐸|fruit:🍎|fries:🍟|frame:🖼️")],
 ["st","blend",pairs("star:⭐|stop:🛑|stone:🪨|stadium:🏟️")],
 ["sw","blend",pairs("swim:🏊|swan:🦢|sweet:🍬|swing:🛝")],
 ["tr","blend",pairs("tree:🌳|train:🚆|truck:🚚|trophy:🏆")],
];
// Textes à lire : [titre, lignes, question, bonne réponse, mauvaises]
const TEXTS = [["The Fat Cat", ["A fat cat sat on a mat.", "A man has a hat.", "The cat naps in the hat!"], "Where does the cat nap?", "🎩", "🚐", "🛁"], ["Fun in the Sun", ["It is fun in the sun.", "Ben and Pam run and run.", "Then they sit and have a bun."], "What do they have?", "🍞", "🐟", "🔑"], ["The Big Pig", ["A big pig can dig.", "It digs in the mud.", "It finds a red cup."], "What does the pig find?", "🏆", "🎩", "🚗"], ["At the Shop", ["I go to the shop with Dad.", "We get fish and chips.", "Then we rush back home."], "What do they get?", "🐟", "🎂", "🍌"], ["The Duck", ["A duck has a sock.", "The sock is on a rock.", "Quack! The duck is in luck."], "What has the duck got?", "🧦", "🔒", "🔔"], ["The King", ["The king has a long ring.", "He sings on a swing.", "Ding, dong, ding!"], "Who sings?", "🤴", "🐝", "🐸"], ["The Sheep", ["A sheep sleeps under a tree.", "A bee lands on its feet.", "The sheep wakes up. Beep!"], "What lands on the sheep?", "🐝", "🦉", "🍃"], ["Rain and Train", ["We wait for the train in the rain.", "A snail waits too.", "The train is late."], "Who waits too?", "🐌", "🐐", "🦈"], ["The Boat", ["A goat has a red coat.", "He gets on a boat.", "The boat can float."], "What does the goat get on?", "⛵", "🚆", "🚗"], ["The Mouse", ["A mouse lives in my house.", "It is round and brown.", "It hides from the owl."], "Who does the mouse hide from?", "🦉", "🐄", "🐑"], ["The Race Car", ["My car is at the start.", "I hear the crowd shout.", "I zoom far and I win a star!"], "What do I win?", "⭐", "🧸", "🪙"], ["At the Sea", ["The boy and the girl play by the sea.", "They find a toy boat and a leaf.", "What a day of joy!"], "Where do they play?", "🌊", "🏫", "🏥"]];

// Jours 7, 14 et 21 : grand match de révision des 6 jours précédents.
const PROGRAM = READING.map((r, i) => {
  let e = ENGLISH[i], english;
  if (e) english = { title:e[0], fr:e[1], words:pairs(e[2]), phrases:pairs(e[3]) };
  else {
    const prev = ENGLISH.slice(i - 6, i).map(x => ({ w:pairs(x[2]), p:pairs(x[3]) }));
    english = { title:'Championship', fr:'Grand match de révision', words:prev.flatMap((x, k) => [x.w[k % 8], x.w[(k + 3) % 8]]), phrases:prev.map((x, k) => x.p[k % 5]) };
  }
  return { new:r.new, words:pairs(r.words), tricky:r.tricky.concat(r.tricky2 || []), story:r.story, q:r.q, english, daily:DAILY[i] };
});

if (typeof module !== 'undefined') module.exports = { PROGRAM, SOUNDS, TEAMS, TEXTS, VIDEOS };
