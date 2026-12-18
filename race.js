// 경기 계산. 그림과 무관해요. "t초에 누가 어디에 있나"를 구해요
export function createRace (data) {
  const [f1, f2] = data.ref.s, cars = {};
  for (const id in data.run) { // [시각, 달린 랩 수] 점들. 구간을 통과한 실제 시각이에요
    const pts = [], laps = data.run[id];
    const add = (t, p) => { const last = pts[pts.length - 1]; if (t != null && (!last || (t > last[0] && p > last[1]))) pts.push([t, p]); };
    laps.forEach(([start, a, b, c, time], i) => {
      if (start == null) return;
      add(start, i);
      if (a != null) { add(start + a, i + f1); if (b != null) add(start + a + b, i + f2); }
      if (time != null) add(start + time, i + 1);
      else if (a != null && b != null && c != null) add(start + a + b + c, i + 1);
    });
    if (pts.length) cars[id] = { pts, end: pts[pts.length - 1][0], done: pts[pts.length - 1][1] };
  }
  const ids = Object.keys(cars).map(Number);
  const find = (pts, v, q) => { let lo = 0, hi = pts.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m][q] <= v) lo = m; else hi = m; } return lo; };
  const mix = (pts, v, q) => {
    if (v <= pts[0][q]) return pts[0][1 - q];
    const n = pts.length - 1;
    if (v >= pts[n][q]) return pts[n][1 - q];
    const i = find(pts, v, q), a = pts[i], b = pts[i + 1];
    return a[1 - q] + (b[1 - q] - a[1 - q]) * (v - a[q]) / (b[q] - a[q]);
  };
  const gridOf = (id) => data.grid[id] || 99;
  const at = (id, t) => { // 출발할 때는 출발 순서대로 조금씩 뒤에 서요
    const p = cars[id] ? mix(cars[id].pts, t, 0) : 0, back = (gridOf(id) < 99 ? gridOf(id) : 22) * 0.0016;
    return p - back * Math.max(0, 1 - p / f1);
  };
  const end = Math.max(...ids.map((id) => cars[id].end));
  const finished = (id) => cars[id].done >= data.laps - 0.001;
  const winEnd = Math.min(...ids.filter(finished).map((id) => cars[id].end));
  const isOut = (id, t) => t > cars[id].end + 5 && cars[id].end < winEnd - 1;

  function order (t) { // 공식 순위 기록을 따르고, 멈춘 차는 맨 뒤로
    const pos = {};
    ids.forEach((id) => { pos[id] = gridOf(id); });
    for (const [s, id, p] of data.feed) { if (s > t) break; pos[id] = p; }
    return ids.slice().sort((a, b) => isOut(a, t) - isOut(b, t) || (isOut(a, t) ? cars[b].done - cars[a].done : pos[a] - pos[b]));
  }
  function gap (id, lead, t) { // 선두가 같은 자리를 지난 지 몇 초인지
    const p = at(id, t), q = at(lead, t);
    if (q - p >= 1) { const n = Math.floor(q - p); return `+${n} lap${n > 1 ? 's' : ''}`; }
    const s = Math.min(t, cars[id].end) - mix(cars[lead].pts, p, 1);
    return p < f1 * 0.5 ? '' : '+' + Math.max(0, s).toFixed(1);
  }
  // 랩을 마친 시각의 순서로 랩마다 순위를 매겨요. 0은 출발 순서
  const byLap = {};
  ids.forEach((id) => { byLap[id] = [data.grid[id] || null]; });
  for (let lap = 1; lap <= data.laps; lap++) {
    ids.filter((id) => cars[id].done >= lap - 0.001).map((id) => [id, mix(cars[id].pts, lap, 1)]).sort((a, b) => a[1] - b[1]).forEach(([id], i) => { byLap[id][lap] = i + 1; });
  }
  const tyre = (id, lap) => data.stints.filter((s) => s[0] === +id && s[1] <= lap).pop()?.[3];
  const leaderLap = (t) => Math.min(data.laps, Math.floor(Math.max(...ids.map((id) => cars[id].done >= 0 ? mix(cars[id].pts, t, 0) : 0)) + 1e-6) + 1);
  const lapTime = (lap) => Math.min(...ids.filter((id) => cars[id].done >= lap - 1).map((id) => mix(cars[id].pts, lap - 1, 1))); // 선두가 그 랩을 시작한 시각
  return { ids, cars, at, order, gap, isOut, byLap, tyre, leaderLap, lapTime, end, winEnd };
}
