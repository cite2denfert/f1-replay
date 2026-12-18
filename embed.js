// 태블로 확장 프로그램이 아니라 보통 웹페이지로 리플레이를 열 때 써요 (태블로 퍼블릭의 '웹 페이지' 개체용)
// 라운드와 드라이버는 주소에서 받아요: embed.html?round=4&driver=Hamilton
// 리플레이(main.js)는 그대로 쓰고, 태블로 대신 같은 모양으로 표를 건네줘요
(function () {
  const q = new URLSearchParams(location.search), cells = (a) => a.map((v) => ({ value: v, formattedValue: String(v) }));
  const COLS = ['Driver', 'Round', 'Color code', 'Highlight', 'Team', 'Finish'], columns = COLS.map((fieldName, index) => ({ fieldName, index }));
  let table = [], who = q.get('driver') || '', changed = () => {};
  const rows = () => table.map((r) => cells([r.name, r.round, r.color, r.name === who, r.team, r.end]));

  async function load () {
    const res = await fetch('data/season.json');
    if (!res.ok) throw new Error(`season.json ${res.status}`);
    const s = await res.json(), n = parseInt(q.get('round'), 10); // 태블로는 '4 Miami GP'처럼 보이는 글자를 보낼 수 있어요
    const r = s.rounds.find((x) => x.n === n) || s.rounds[s.rounds.length - 1];
    table = r.result.map((x) => { const d = s.drivers[x.id], team = r.team[x.id] || d.team; return { name: d.name, round: r.n, color: s.teams[team], team, end: x.pos ?? (x.out || 'NC') }; });
    if (!who) who = table.find((x) => x.end === 1)?.name || ''; // 드라이버가 없으면 우승자
  }

  const worksheet = {
    getVisualSpecificationAsync: async () => ({ activeMarksSpecificationIndex: 0, marksSpecifications: [{ encodings: ['driver', 'round', 'color', 'highlight'].map((id, i) => ({ id, field: { name: COLS[i] } })) }] }),
    getSummaryDataReaderAsync: async () => ({ pageCount: 1, getPageAsync: async () => ({ columns, data: rows() }), releaseAsync: async () => {} }),
    getSelectedMarksAsync: async () => ({ data: [] }),
    selectTuplesAsync: async (ids) => { if (ids.length) { who = table[ids[0] - 1].name; changed(); } }, // 차를 누르면 리플레이 안에서만 바뀌어요
    addEventListener: (_, f) => { changed = f; }
  };
  window.tableau = { extensions: { initializeAsync: load, worksheetContent: { worksheet } }, TableauEventType: {}, SelectOptions: {} };
})();
