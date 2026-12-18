// 태블로가 준 라운드, 드라이버, 팀 색을 받아 경기를 다시 보여줘요
// 태블로에서 오는 것: 라운드, 드라이버, 팀, 색, 강조할 드라이버, 최종 순위. 서버의 data 폴더에서 오는 것: 구간 통과 시각, 트랙 모양, 지도
// race.js(계산)와 track.js(그림)는 f1-race 폴더의 것을 그대로 써요
import { createRace } from './race.js';
import { createTrack } from './track.js';

const $ = (s) => document.querySelector(s), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const INK = '#f2f3f5', SUB = '#9da4ad', NEED = { driver: 'Driver', round: 'Round' };
const ICON = { play: 'M3 1 L14 8 L3 15 Z', pause: 'M2 1 H6 V15 H2 Z M10 1 H14 V15 H10 Z' };
const json = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(`${u} ${r.status}`); return r.json(); });
const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const bare = (name) => name.replace(/^[^\s()]+\((.*)\)$/, '$1');

let sheet = null, select = null, names = {}; // names: 차 번호 → [이름, 약자]
let rows = {}, who = 0, round = 0, data = null, race = null, t = 0, playing = false, speed = 30, hover = null;
const held = window.SeasonSignal.listen(() => setPlaying(false)); // Play season 중에는 멈춰 있어요
const canvas = $('#stage canvas'), track = createTrack(canvas, () => frame(), window.LOOK), input = $('#seek input'), tip = $('#tip');

function say (text) { $('#msg').textContent = text; $('#msg').hidden = !text; if (text) setPlaying(false); }
const fail = (what, e) => { console.error('f1-replay:', what, e.message || e); return what + (e.message || e); };

// ---------- 태블로에서 받기 ----------
async function readTable () {
  const spec = await sheet.getVisualSpecificationAsync(), fields = {};
  for (const e of spec.marksSpecifications[spec.activeMarksSpecificationIndex]?.encodings || []) fields[e.id] ||= e.field?.name;
  const missing = Object.keys(NEED).filter((k) => !fields[k]).map((k) => NEED[k]);
  if (missing.length) throw Object.assign(new Error(`Drop a field on ${missing.join(' and ')} on the Marks card.`), { plain: true });
  const { columns, data: cells } = await window.TableauReader.table(sheet);
  return { fields, columns, cells };
}
const update = window.TableauReader.keep(async (stale) => {
  const { fields, columns, cells } = await readTable();
  if (stale()) return; // 더 새로운 데이터가 오고 있으면 버려요
  if (!cells.length) return say('No data. Check the filters.');
  const at = (name) => columns.find((c) => c.fieldName === name)?.index, extra = (re) => columns.find((c) => re.test(bare(c.fieldName)))?.index;
  const iDriver = at(fields.driver), iRound = at(fields.round), iColor = at(fields.color), iOn = at(fields.highlight), iTeam = extra(/^team$/i), iEnd = extra(/^finish$/i);
  const rounds = new Set(cells.map((c) => Number(c[iRound].value)));
  if (rounds.size > 1) return say('This sheet has more than one round. Filter it to one.');
  const idOf = Object.fromEntries(Object.entries(names).map(([id, [name]]) => [name, +id])), next = {};
  let star = 0;
  cells.forEach((c, row) => {
    const id = idOf[c[iDriver].value], color = iColor === undefined ? '' : String(c[iColor].value);
    if (!id) return;
    next[id] = { row, id: String(c[iDriver].value), color: /^#[0-9a-f]{6}$/i.test(color) ? color : '#8b929c', team: iTeam === undefined ? '' : c[iTeam].formattedValue, end: iEnd === undefined ? '' : String(c[iEnd].value) };
    if (iOn !== undefined && String(c[iOn].value).toLowerCase() === 'true') star = id;
  });
  const want = [...rounds][0];
  if (want !== round || !race) {
    const [d, map] = await Promise.all([json(`data/${want}.json`), json(`data/map-${want}.json`).catch(() => null)]);
    if (stale()) return;
    rows = next; who = star; round = want; data = d; race = createRace(d); t = 0; hover = null;
    input.max = Math.ceil(race.end);
    say('');
    const quiet = calm || held(); // 멈춰 있을 때는 서킷이 돌며 나타나는 것도 빼요 (지도를 매번 다시 그려서 무거워요)
    track.set(d.track, d.ref.s, d.turns, quiet, map);
    setPlaying(!quiet);
  } else { rows = next; who = star; say(''); }
  select.setField(fields.driver);
  seekBar();
  frame();
}, (e) => say(e.plain ? e.message : fail('Could not show the replay. ', e)));

// ---------- 재생 ----------
function setPlaying (on) {
  if (on && race && t >= race.end) t = 0;
  playing = on;
  $('#play path').setAttribute('d', on ? ICON.pause : ICON.play);
  $('#play').setAttribute('aria-label', on ? 'Pause' : 'Play');
}
$('#play').onclick = () => setPlaying(!playing);
[10, 30, 90].forEach((v) => {
  const b = document.createElement('button');
  b.textContent = v + '×';
  b.setAttribute('aria-pressed', v === speed);
  b.onclick = () => { speed = v; document.querySelectorAll('#speed button').forEach((o) => o.setAttribute('aria-pressed', o === b)); };
  $('#speed').append(b);
});
input.oninput = () => { t = +input.value; frame(); };
let prev = 0;
requestAnimationFrame(function tick (ms) {
  const dt = Math.min(0.05, (ms - prev) / 1000);
  prev = ms;
  if (playing && race) { t = Math.min(race.end, t + dt * speed); if (t >= race.end) setPlaying(false); frame(); }
  requestAnimationFrame(tick);
});

function el (parent, tag, attrs, text) {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (text !== undefined) n.textContent = text;
  parent.appendChild(n);
  return n;
}
function seekBar () { // 시간 막대: 세이프티카 구간(노랑)과 고른 드라이버의 피트 스톱(세모)
  const svg = $('#seek svg'), W = $('#seek').clientWidth, x = (s) => s / race.end * W;
  svg.replaceChildren();
  el(svg, 'rect', { x: 0, y: 16, width: W, height: 3, fill: '#3a3f47' });
  let edge = -99;
  data.flags.forEach(([kind, a, b]) => {
    el(svg, 'rect', { x: x(a), y: 14, width: Math.max(3, x(b) - x(a)), height: 7, fill: '#e0a526' });
    if (x(a) - edge > 4) { const left = Math.min(x(a), W - 56); edge = left + el(svg, 'text', { x: left, y: 8, fill: SUB, 'font-size': 11 }, kind).getComputedTextLength(); }
  });
  el(svg, 'rect', { class: 'past', x: 0, y: 16, width: 0, height: 3, fill: INK });
  data.stints.filter((s) => s[0] === who && s[1] > 1 && data.run[who]?.[s[1] - 1]).forEach((s) => el(svg, 'path', { d: `M${x(data.run[who][s[1] - 1][0])} 24 l4 7 h-8 Z`, fill: SUB }));
  el(svg, 'circle', { class: 'knob', cy: 17.5, r: 6, fill: INK });
}
function status (list) { // 고른 드라이버가 지금 몇 등인지
  if (!who) return '';
  const name = names[who][0], i = list.indexOf(who), end = rows[who]?.end;
  if (i < 0) return `${name} did not start`;
  if (t >= race.end && end) return isNaN(end) ? `${name}: ${end}` : `${name} finished ${nth(+end)}`;
  if (race.isOut(who, t)) return `${name} is out`;
  const gap = i ? race.gap(who, list[0], t) : '';
  return `${name} ${nth(i + 1)}${gap ? `, ${gap}${/lap/.test(gap) ? '' : ' s'} to the leader` : ''}`;
}
function frame () {
  if (!race) return;
  const list = race.order(t), name = (id) => names[id]?.[0] || String(id);
  const cars = list.filter((id) => !race.isOut(id, t)).map((id, i) => ({ id, p: race.at(id, t), color: rows[id]?.color || '#8b929c', big: id === who, label: id === who || id === hover ? name(id) : i < 3 ? names[id]?.[1] || '' : '' }));
  cars.sort((a, b) => a.big - b.big || a.p - b.p);
  track.draw(cars, t > 2 && t < race.winEnd + 20);
  const lap = race.leaderLap(t), x = t / race.end * $('#seek').clientWidth, b = document.createElement('b');
  b.textContent = lap;
  $('#lap').replaceChildren(b, ` / ${data.laps} laps`);
  $('#now').textContent = status(list);
  input.value = t;
  input.setAttribute('aria-valuetext', `Lap ${lap}`);
  $('#seek .past')?.setAttribute('width', x);
  $('#seek .knob')?.setAttribute('cx', x);
}

// ---------- 마우스: 끌면 회전, 차를 누르면 그 드라이버를 선택 ----------
function showTip (e, lines) {
  tip.replaceChildren(...lines.filter(Boolean).map((s, i) => { const n = document.createElement(i ? 'div' : 'strong'); n.textContent = s; return n; }));
  tip.hidden = false;
  tip.style.transform = `translate(${Math.max(4, Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 6))}px, ${Math.max(4, Math.min(e.clientY + 14, innerHeight - tip.offsetHeight - 6))}px)`;
}
let drag = null, dragged = false;
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, far: 0 }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!race) return;
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.far += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
    if (drag.far > 4) { tip.hidden = true; canvas.style.cursor = 'grabbing'; track.rotate(dx, dy); }
    return;
  }
  const b = canvas.getBoundingClientRect(), h = track.hit(e.clientX - b.left, e.clientY - b.top);
  hover = h?.car ?? null;
  canvas.style.cursor = hover ? 'pointer' : 'grab';
  if (hover) showTip(e, [names[hover]?.[0], rows[hover]?.team, `Now ${nth(race.order(t).indexOf(hover) + 1)}`]); else if (h) showTip(e, [`${h.v} km/h`, h.corner && `Turn ${h.corner}`, `Speed here on the fastest ${data.ref.quali ? 'qualifying ' : ''}lap`]); else tip.hidden = true;
  if (!playing) frame();
});
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { dragged = drag?.far > 4; drag = null; canvas.style.cursor = 'grab'; });
canvas.addEventListener('mouseleave', () => { hover = null; tip.hidden = true; });
function pick (id) { if (rows[id] && id !== who) select.pick(rows[id]).catch((e) => fail('Could not select. ', e)); }
canvas.addEventListener('click', () => { if (hover && !dragged) pick(hover); });

let timer = 0;
new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(() => { if (race) { track.layout(); seekBar(); frame(); } }, 80); }).observe($('#stage'));
tableau.extensions.initializeAsync().then(async () => {
  sheet = tableau.extensions.worksheetContent.worksheet;
  select = window.StandingsSelect.create(sheet);
  names = await json('data/names.json');
  sheet.addEventListener(tableau.TableauEventType.SummaryDataChanged, update);
  await update();
  console.log('f1-replay: ready');
  window.REPLAY = { pick, seek: (lap) => { t = race.lapTime(lap) + 20; frame(); }, end: () => { t = race.end; frame(); }, pause: () => setPlaying(false), state: () => ({ round, who, t, playing, lap: race.leaderLap(t), text: $('#now').textContent }) }; // 확인용
}).catch((e) => say(fail('Open this inside a Tableau worksheet. ', e)));