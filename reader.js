// 태블로에서 표를 읽어요. 순위, 리플레이, 조작 바가 같이 써요
// 읽는 도중에 매개변수가 또 바뀌면 태블로가 읽기를 끊고 internal-error를 내요. 다시 읽으라는 신호가 꼭 오는 것도 아니에요.
// 그래서 한 번에 하나씩만 읽고, 끊기면 잠깐 기다렸다가 다시 읽어요. 그동안 화면에는 앞의 그림이 남아 있어요
(function () {
  const WAITS = [200, 500, 1000, 2000, 5000]; // 다시 읽기까지 기다리는 시간. 다 쓰면 안내를 띄우고 마지막 간격으로 계속 시도해요

  const LIMIT = 15000; // 태블로가 대답을 아예 안 하면 이만큼만 기다려요

  async function table (sheet) {
    const reader = await sheet.getSummaryDataReaderAsync(undefined, { ignoreSelection: true });
    try {
      let columns = [];
      const data = [];
      for (let p = 0; p < reader.pageCount; p++) { const page = await reader.getPageAsync(p); columns = page.columns; data.push(...page.data); }
      return { columns, data };
    } finally { await reader.releaseAsync().catch(() => {}); } // 다 읽은 뒤에 정리만 실패한 것은 괜찮아요
  }

  // work(stale): 읽고 그리는 일. stale()이 true면 더 새로운 데이터가 오고 있으니 버려요
  // giveUp(e): 여러 번 실패했을 때, 또는 다시 해도 소용없는 문제(e.plain)일 때 안내하는 일
  // 돌려주는 함수를 데이터가 바뀔 때마다 부르면 돼요
  function keep (work, giveUp) {
    let again = false, running = null, wake = null, turn = 0;
    const wait = (ms) => new Promise((ok) => { const id = setTimeout(ok, ms); wake = () => { clearTimeout(id); ok(); }; });
    async function run () {
      let tries = 0;
      while (again) {
        again = false;
        const mine = ++turn;
        let limit = 0;
        try {
          await Promise.race([work(() => again || mine !== turn), new Promise((_, no) => { limit = setTimeout(() => no(new Error('Tableau did not answer.')), LIMIT); })]);
          tries = 0;
        } catch (e) {
          turn++; // 늦게 온 대답은 버려요
          if (again) continue;
          if (e.plain) { giveUp(e); continue; }
          if (tries >= WAITS.length - 1) giveUp(e); else console.warn(`f1: reading again (${tries + 1}).`, e.message || e);
          await wait(WAITS[Math.min(tries, WAITS.length - 1)]);
          tries++;
          again = true;
        } finally { clearTimeout(limit); }
      }
      running = null;
    }
    return () => { again = true; wake?.(); return running ||= run(); };
  }
  window.TableauReader = { table, keep };
})();
