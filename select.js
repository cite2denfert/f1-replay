// 줄을 눌렀을 때 태블로에 '이 줄을 선택했어요'라고 알려요. 대시보드의 매개변수 동작이 이 선택을 따라 움직여요
// 줄 번호는 데이터를 받은 순서대로 1부터예요 (태블로 2026.3에서 확인)
(function () {
  function create (sheet) {
    let field = '', turn = 0;
    const send = (ids) => sheet.selectTuplesAsync(ids, tableau.SelectOptions.Simple);

    async function pick (d) {
      const mine = ++turn, marks = await sheet.getSelectedMarksAsync();
      if (mine !== turn) return;
      // 이미 선택된 줄이면 풀었다가 다시 선택해야 동작이 일어나요
      const again = marks.data.some((t) => { const c = t.columns.find((x) => x.fieldName === field); return c && t.data.some((cells) => String(cells[c.index].value) === d.id); });
      if (again) await send([]);
      if (mine === turn) await send([d.row + 1]);
    }
    return { pick, setField: (name) => { field = name; } };
  }
  window.StandingsSelect = { create };
})();
