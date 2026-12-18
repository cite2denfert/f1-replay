// 서킷과 달리는 차. 배경은 그 서킷이 있는 곳의 실제 지도, 트랙 가운데 선의 밝기는 속도예요. 끌면 돌아가요
const RAMP = [[44, 74, 128], [40, 112, 214], [72, 174, 255], [214, 244, 255]]; // 느림 → 빠름 (한 가지 색의 밝기)
const ramp = (u, a = 1) => {
  const t = Math.max(0, Math.min(0.9999, u)) * (RAMP.length - 1), i = Math.floor(t);
  return `rgba(${RAMP[i].map((v, k) => Math.round(v + (RAMP[i + 1][k] - v) * (t - i))).join(',')},${a})`;
};
const BASE = { font: "'Segoe UI', 'Helvetica Neue', Arial, sans-serif", bg: '#0f1114', sub: '#9da4ad',
  land: { ground: '#171c20', green: '#1b2f27', water: '#12354c', street: '#272e35', road: '#39424c', building: '#2f3841' } }; // 배경은 트랙보다 어둡게
const PITCH = 0.74; // 내려다보는 정도 (1이면 바로 위에서)

// look: 색과 글꼴 바꾸기 (BASE와 같은 모양, 바꿀 것만)
export function createTrack (canvas, onTurn = () => {}, look = {}) {
  const FONT = look.font || BASE.font, BG = look.bg || BASE.bg, SUB = look.sub || BASE.sub, LAND = { ...BASE.land, ...look.land };
  const g = canvas.getContext('2d'), still = document.createElement('canvas'), land = document.createElement('canvas');
  let track = null, marks = null, map = null, corners = [], model = [], pts = [], N = 0, W = 0, H = 0, dpr = 1, R = 1;
  let angle = 0, pitch = PITCH, k = 1, ox = 0, oy = 0, width = 14, base = 5, lo = 0, hi = 1, raf = 0;

  // 미터 좌표 → 원근이 있는 화면 좌표 [x, y, 가까울수록 큰 배율]
  function project (x, y, a = angle, p = pitch) {
    const c = Math.cos(a), s = Math.sin(a), rx = x * c - y * s, ry = x * s + y * c, f = 2.8 * R / (2.8 * R + ry * Math.sqrt(1 - p * p));
    return [rx * f, -ry * p * f, f];
  }
  function fit (a, p) {
    const q = model.map(([x, y]) => project(x, y, a, p)), xs = q.map((v) => v[0]), ys = q.map((v) => v[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const top = 46, bottom = 44;
    const scale = Math.min((W - 90) / (x1 - x0), (H - top - bottom) / (y1 - y0));
    return { k: scale, ox: W / 2 - (x0 + x1) / 2 * scale, oy: top + (H - top - bottom) / 2 - (y0 + y1) / 2 * scale };
  }

  function layout () {
    const box = canvas.parentElement;
    W = box.clientWidth; H = box.clientHeight; dpr = Math.min(2, devicePixelRatio || 1);
    if (!W || !H || !track) return;
    for (const c of [canvas, still, land]) { c.width = W * dpr; c.height = H * dpr; }
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    width = Math.max(9, Math.min(15, W / 56));
    view();
  }
  function view () { // 지금 각도로 다시 계산하고 그려요
    if (!W || !model.length) return;
    ({ k, ox, oy } = fit(angle, pitch));
    const zs = track.map((p) => p[2]), z0 = Math.min(...zs), span = Math.max(...zs) - z0;
    const lift = span ? Math.min(14, 2 + span * 0.16) / span : 0, up = Math.sqrt(1 - pitch * pitch) / Math.sqrt(1 - PITCH * PITCH); // 높낮이는 보기 쉽게 키워요
    pts = model.map(([x, y], i) => {
      const [sx, sy, f] = project(x, y), h = (zs[i] - z0) * lift * up * f;
      return { x: ox + sx * k, y: oy + sy * k - h, h: h + base * up * f, f, v: track[i][3] };
    });
    paint();
    onTurn();
  }

  const line = (c, dy = 0) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p.x, p.y + dy) : c.moveTo(p.x, p.y + dy)); c.closePath(); };
  const normal = (i) => { const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return [-(b.y - a.y) / l, (b.x - a.x) / l]; };

  function paint () { // 움직이지 않는 부분은 한 번만 그려 둬요
    const c = still.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    c.lineJoin = c.lineCap = 'round';
    if (map) { ground(); c.drawImage(land, 0, 0, W, H); }
    // 바닥 그림자
    for (const [w, a] of [[3.2, 0.16], [2, 0.3]]) {
      c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p.x, p.y + p.h + 5) : c.moveTo(p.x, p.y + p.h + 5)); c.closePath();
      c.strokeStyle = `rgba(0,0,0,${a})`; c.lineWidth = width * w; c.stroke();
    }
    // 트랙 옆면 (높은 곳일수록 길어요). 뒤에서 앞으로
    const order = pts.map((_, i) => i).sort((a, b) => pts[a].f - pts[b].f);
    for (const i of order) {
      const a = pts[i], b = pts[(i + 1) % N], w = width * a.f * 0.36;
      const face = c.createLinearGradient(0, a.y, 0, a.y + a.h + w);
      face.addColorStop(0, '#3a4350'); face.addColorStop(0.4, '#20252d'); face.addColorStop(1, '#111418');
      c.fillStyle = c.strokeStyle = face; c.lineWidth = 1;
      c.beginPath(); c.moveTo(a.x, a.y + w); c.lineTo(b.x, b.y + w); c.lineTo(b.x, b.y + b.h + w); c.lineTo(a.x, a.y + a.h + w); c.closePath(); c.fill(); c.stroke();
    }
    // 노면: 밝은 가장자리 → 아스팔트
    const strip = (extra, color) => order.forEach((i) => { const a = pts[i], b = pts[(i + 1) % N]; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.strokeStyle = color; c.lineWidth = width * a.f + extra; c.stroke(); });
    strip(3, '#8d97a6'); strip(0, '#20242a');
    // 가운데 선: 밝을수록 빠른 곳
    c.lineCap = 'round';
    for (const i of order) { const a = pts[i], b = pts[(i + 1) % N]; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.strokeStyle = ramp((a.v - lo) / (hi - lo || 1)); c.lineWidth = 2.5; c.stroke(); }
    // 출발선. 이름은 트랙에서 먼 쪽에 적어요
    const p = pts[0], [nx, ny] = normal(0), r = width * p.f / 2 + 5;
    c.beginPath(); c.moveTo(p.x - nx * r, p.y - ny * r); c.lineTo(p.x + nx * r, p.y + ny * r); c.strokeStyle = '#fff'; c.lineWidth = 4; c.stroke();
    const spots = [1, -1].flatMap((s) => [[p.x + nx * s * (r + 12) + (Math.abs(nx) > 0.35 ? Math.sign(nx * s) * 32 : 0), p.y + ny * s * (r + 12)]]);
    const clear = ([x, y]) => x < 40 || x > W - 40 || y < 8 || y > H - 30 ? 0 : Math.min(...pts.map((q) => Math.hypot(Math.max(0, Math.abs(q.x - x) - 34), Math.max(0, Math.abs(q.y - y) - 6))));
    const spot = spots.sort((a, b) => clear(b) - clear(a))[0];
    if (clear(spot) > width * 0.6) write(c, 'Start / Finish', ...spot, '#c3c9d2', 11);
    // 범례
    const bar = c.createLinearGradient(0, 0, 90, 0);
    RAMP.forEach((_, i) => bar.addColorStop(i / (RAMP.length - 1), ramp(i / (RAMP.length - 1))));
    c.save(); c.translate(0, H - 5); c.fillStyle = bar; c.fillRect(0, 0, 90, 3); c.restore();
    write(c, `${lo}`, 0, H - 14, SUB, 11, 'left'); write(c, `${hi} km/h`, 90, H - 14, SUB, 11, 'right');
    write(c, 'Drag to rotate', W, H - 8, SUB, 11, 'right');
  }

  function ground () { // 배경 지도. 가장자리는 화면 바탕으로 스며들게 흐려요
    const c = land.getContext('2d'), ca = Math.cos(angle), sa = Math.sin(angle), q = Math.sqrt(1 - pitch * pitch), far = 2.8 * R;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = LAND.ground; c.fillRect(0, 0, W, H);
    c.lineJoin = 'round'; c.lineCap = 'butt';
    const trace = (p) => { for (let i = 0; i < p.length; i += 2) { const ry = Math.max(-2.6 * R, p[i] * sa + p[i + 1] * ca), f = far / (far + ry * q) * k, x = ox + (p[i] * ca - p[i + 1] * sa) * f, y = oy - ry * pitch * f + base; if (i) c.lineTo(x, y); else c.moveTo(x, y); } };
    const fill = (list, color) => { c.fillStyle = color; for (const s of list) { c.beginPath(); s.forEach(trace); c.fill('evenodd'); } };
    const stroke = (list, color, meters, min) => { c.beginPath(); list.forEach(trace); c.strokeStyle = color; c.lineWidth = Math.max(min, meters * k); c.stroke(); };
    fill(map.green, LAND.green); fill(map.water, LAND.water);
    stroke(map.river, LAND.water, 12, 1.5); stroke(map.street, LAND.street, 7, 0.8); stroke(map.road, LAND.road, 14, 1.3);
    fill(map.building, LAND.building);
    c.globalCompositeOperation = 'destination-in';
    const mid = project(0, 0), r = 2.45 * R * k;
    c.save(); c.translate(ox + mid[0] * k, oy + mid[1] * k); c.scale(1, pitch * 0.8);
    const round = c.createRadialGradient(0, 0, 0, 0, 0, r); round.addColorStop(0, '#000'); round.addColorStop(0.55, '#000'); round.addColorStop(1, 'transparent');
    c.fillStyle = round; c.fillRect(-W * 2, -H * 4, W * 4, H * 8); c.restore();
    for (const [x, y, w] of [[W, 0, Math.min(90, W * 0.12)], [0, H, Math.min(60, H * 0.16)]]) {
      const size = x || y, e = c.createLinearGradient(0, 0, x, y); e.addColorStop(0, 'transparent'); e.addColorStop(w / size, '#000'); e.addColorStop(1 - w / size, '#000'); e.addColorStop(1, 'transparent');
      c.fillStyle = e; c.fillRect(0, 0, W, H);
    }
  }

  function write (c, text, x, y, color, size, align = 'center', weight = 400) {
    c.font = `${weight} ${size}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle';
    c.lineWidth = 4; c.strokeStyle = BG; c.lineJoin = 'round'; c.strokeText(text, x, y);
    c.fillStyle = color; c.fillText(text, x, y);
  }
  const place = (p) => { const f = ((p % 1) + 1) % 1 * N, i = Math.floor(f) % N, u = f - Math.floor(f), a = pts[i], b = pts[(i + 1) % N]; return [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.f]; };

  // cars: [{ id, p(달린 랩), color, name, big(고른 차), label }], 뒤에 있는 것이 위에 그려져요
  let last = [];
  function draw (cars, moving) {
    if (!pts.length) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(still, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.lineCap = 'round';
    last = cars.map((c) => ({ ...c, at: place(c.p) }));
    for (const c of last) { // 차가 노면에 비추는 빛
      const r = (c.big ? 34 : 17) * c.at[2];
      g.save(); g.translate(c.at[0], c.at[1]); g.scale(1, pitch);
      const pool = g.createRadialGradient(0, 0, 0, 0, 0, r);
      pool.addColorStop(0, c.color + (c.big ? 'b0' : '70')); pool.addColorStop(1, c.color + '00');
      g.fillStyle = pool; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.restore();
    }
    for (const c of last) { // 지나온 자리에 남는 빛
      if (!moving) break;
      const tail = c.big ? 0.05 : 0.018, steps = c.big ? 18 : 7;
      for (let j = 0; j < steps; j++) {
        const a = place(c.p - tail * (1 - j / steps)), b = place(c.p - tail * (1 - (j + 1) / steps));
        g.globalAlpha = (j + 1) / steps * (c.big ? 0.95 : 0.55); g.strokeStyle = c.color; g.lineWidth = (c.big ? 6 : 3.5) * (j + 1) / steps + 0.5;
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      }
    }
    g.globalAlpha = 1;
    const star = last.find((c) => c.big), tall = 30;
    if (star) { // 고른 차는 깃대를 세워 어디서든 보이게 해요
      const pole = g.createLinearGradient(0, star.at[1], 0, star.at[1] - tall);
      pole.addColorStop(0, '#ffffff'); pole.addColorStop(1, '#ffffff80');
      g.strokeStyle = pole; g.lineWidth = 1.5; g.beginPath(); g.moveTo(star.at[0], star.at[1]); g.lineTo(star.at[0], star.at[1] - tall); g.stroke();
    }
    for (const c of last) {
      const r = (c.big ? 7.5 : 5) * c.at[2];
      g.beginPath(); g.arc(c.at[0], c.at[1], r + 1.5, 0, 7); g.fillStyle = c.big ? '#fff' : BG; g.fill();
      g.beginPath(); g.arc(c.at[0], c.at[1], r, 0, 7); g.fillStyle = c.color; g.fill();
    }
    const used = [];
    for (const c of last.filter((q) => q.label).reverse()) {
      g.font = `600 12px ${FONT}`;
      const w = g.measureText(c.label).width + 12, x = Math.max(2, Math.min(W - w - 2, c.at[0] - w / 2));
      const y = (c.big ? [Math.max(1, c.at[1] - tall - 18)] : [c.at[1] - 30, c.at[1] + 13, c.at[1] - 52, c.at[1] + 35]).find((v) => v > 0 && v < H - 20 && !used.some((u) => Math.abs(u.y - v) < 21 && x < u.x + u.w + 3 && u.x < x + w + 3));
      if (y === undefined) continue;
      used.push({ x, y, w });
      g.beginPath(); g.roundRect(x, y, w, 19, 3); g.fillStyle = c.big ? '#fff' : 'rgba(31,35,41,.94)'; g.fill();
      g.fillStyle = c.big ? '#0f1114' : '#f2f3f5'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(c.label, x + 6, y + 10);
    }
  }
  function hit (x, y) { // 마우스 아래의 차, 없으면 서킷의 속도
    let best = null, d = 14;
    for (const c of last) { const l = Math.hypot(c.at[0] - x, c.at[1] - y); if (l < d) { d = l; best = c; } }
    if (best) return { car: best.id };
    d = 14;
    pts.forEach((p, i) => { const l = Math.hypot(p.x - x, p.y - y); if (l < d) { d = l; best = i; } });
    if (best === null) return null;
    const near = corners.find((n) => Math.min(Math.abs(n.i - best), N - Math.abs(n.i - best)) <= 5);
    return { v: pts[best].v, corner: near?.name };
  }
  function set (t, m, turns = [], still = false, area = null) {
    cancelAnimationFrame(raf);
    track = t; marks = m; map = area; N = t.length;
    const cx = (Math.min(...t.map((p) => p[0])) + Math.max(...t.map((p) => p[0]))) / 2, cy = (Math.min(...t.map((p) => p[1])) + Math.max(...t.map((p) => p[1]))) / 2;
    model = t.map(([x, y]) => [x - cx, y - cy]);
    R = Math.max(...model.map(([x, y]) => Math.hypot(x, y)));
    corners = turns.map(([name, i]) => ({ name, i }));
    const vs = t.map((p) => p[3]); lo = Math.min(...vs); hi = Math.max(...vs);
    pitch = PITCH;
    layout();
    if (!W) return;
    let goal = 0, size = 0; // 화면을 가장 크게 채우는 방향
    for (let d = 0; d < 360; d += 5) { const a = d * Math.PI / 180, f = fit(a, pitch).k; if (f > size * 1.001) { size = f; goal = a; } }
    if (still) { angle = goal; return view(); }
    const from = performance.now(); // 새 서킷은 살짝 돌며 나타나요
    const step = (now) => { const u = Math.max(0, Math.min(1, (now - from) / 1300)); angle = goal - 0.7 * (1 - u) ** 3; view(); if (u < 1) raf = requestAnimationFrame(step); };
    step(from);
  }
  function rotate (dx, dy) { cancelAnimationFrame(raf); angle += dx * 0.008; pitch = Math.max(0.4, Math.min(0.94, pitch + dy * 0.003)); view(); }
  return { set, layout, draw, hit, rotate };
}
