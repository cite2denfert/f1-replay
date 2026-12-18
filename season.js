// Play season 중이라고 다른 확장 프로그램에 알려요. 리플레이가 듣고 그동안 멈춰 있어요
// 보내는 값은 '앞으로 몇 ms 동안 멈춰 있을지'예요. 라운드를 넘길 때마다 다시 보내니, 재생하던 창이 꺼져도 멈춘 채로 남지 않아요
(function () {
  const NAME = 'f1-season', STEP = 15000, AFTER = 5000; // AFTER: Stop을 눌러도 이미 보낸 라운드가 늦게 도착할 수 있어요
  const open = () => { try { return new BroadcastChannel(NAME); } catch (e) { return null; } };

  function sender () {
    const ch = open();
    let until = 0;
    const send = (ms) => { until = Date.now() + ms; ch?.postMessage({ ms }); };
    if (ch) ch.onmessage = (e) => { if (e.data?.hello) ch.postMessage({ ms: Math.max(0, until - Date.now()) }); };
    send(0);
    return { step: () => send(STEP), stop: () => { if (until > Date.now()) send(AFTER); }, pick: () => send(0) };
  }

  // onHold: 시즌 재생이 시작되면 불러요. 돌려주는 held(): 지금 멈춰 있어야 하는지
  function listen (onHold) {
    const ch = open();
    let until = 0, heard = false, last = -1e9;
    if (ch) {
      ch.onmessage = (e) => {
        if (typeof e.data?.ms !== 'number') return;
        if (!heard) console.log('f1-replay: season signal connected');
        heard = true;
        const was = until > Date.now();
        until = Date.now() + e.data.ms;
        if (!was && e.data.ms) onHold();
      };
      ch.postMessage({ hello: true });
    }
    return function held () { // 라운드가 바뀔 때 불러요
      const now = Date.now(), quick = now - last < 6000;
      last = now;
      return heard ? until > now : quick; // 신호가 안 오는 곳에서는 라운드가 잇달아 바뀌는지로 짐작해요
    };
  }
  window.SeasonSignal = { sender, listen };
})();
