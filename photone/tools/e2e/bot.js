// In-Page-Spielbot für E2E-Tests: löst echte PointerEvents zeitgenau gegen die Audio-Uhr aus.
// Wird per page.evaluate(...) als String injiziert; liefert ein Promise mit Bot-Statistik.
// eslint-disable-next-line no-unused-vars
window.__runBot = function runBot(opts) {
  const o = Object.assign({ jitterMs: 0, missEvery: 0 }, opts || {});
  return new Promise((resolve, reject) => {
    const start = performance.now();
    const wait = setInterval(() => {
      const g = window.__photoneGame;
      if (g && g.session && g.session.notes.length) {
        clearInterval(wait);
        run(g);
      } else if (performance.now() - start > 20000) {
        clearInterval(wait);
        reject(new Error('Kein laufendes Spiel gefunden'));
      }
    }, 50);

    function run(g) {
      const host = document.querySelector('.play-root');
      const acts = [];
      let pid = 5000;
      let k = 0;
      for (const n of g.session.notes) {
        k++;
        if (o.missEvery && k % o.missEvery === 0) continue;
        const j = (Math.random() - 0.5) * 2 * (o.jitterMs / 1000);
        const id = pid++;
        if (n.type === 'tap') {
          acts.push({ t: n.t + j, kind: 'down', lane: n.lane, id });
          acts.push({ t: n.t + j + 0.05, kind: 'up', id });
        } else if (n.type === 'hold') {
          acts.push({ t: n.t + j, kind: 'down', lane: n.lane, id });
          if (n.dir) {
            acts.push({ t: n.end + j, kind: 'move', id, dir: n.dir });
            acts.push({ t: n.end + j + 0.04, kind: 'up', id });
          } else acts.push({ t: n.end + 0.03, kind: 'up', id });
        } else {
          acts.push({ t: n.t + j - 0.02, kind: 'down', lane: n.lane, id });
          acts.push({ t: n.t + j, kind: 'move', id, dir: n.dir });
          acts.push({ t: n.t + j + 0.04, kind: 'up', id });
        }
      }
      acts.sort((a, b) => a.t - b.t);
      const pos = new Map();
      let i = 0;
      let dispatched = 0;
      const lateness = [];
      const fire = (type, id, x, y) => {
        const ev = new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true, isPrimary: false });
        host.dispatchEvent(ev);
        dispatched++;
      };
      const tick = setInterval(() => {
        const game = window.__photoneGame;
        if (!game) {
          clearInterval(tick);
          resolve({ dispatched, actions: acts.length, meanLateMs: lateness.length ? lateness.reduce((a, b) => a + b, 0) / lateness.length : 0 });
          return;
        }
        if (game.currentPhase === 'paused' || game.currentPhase === 'countdown') return;
        const now = performance.now();
        const t = game.judgeTimeAt(now);
        while (i < acts.length && acts[i].t <= t + 0.0005) {
          const a = acts[i++];
          lateness.push((t - a.t) * 1000);
          const r = game.renderer;
          if (a.kind === 'down') {
            const x = r.receptorX(a.lane);
            const y = r.hitY;
            pos.set(a.id, [x, y]);
            fire('pointerdown', a.id, x, y);
          } else if (a.kind === 'move') {
            const p = pos.get(a.id) || [r.cx, r.hitY];
            const d = 60;
            const [dx, dy] = a.dir === 'up' ? [0, -d] : a.dir === 'down' ? [0, d] : a.dir === 'left' ? [-d, 0] : [d, 0];
            const np = [p[0] + dx, p[1] + dy];
            pos.set(a.id, np);
            fire('pointermove', a.id, np[0], np[1]);
          } else {
            const p = pos.get(a.id) || [r.cx, r.hitY];
            fire('pointerup', a.id, p[0], p[1]);
          }
        }
      }, 1);
    }
  });
};
