// nudge.mjs start_brain tag minutes : try many tiny random changes to one brain, keep a change only if it is faster in clean races, confirmed on a freshly loaded page.
// env W pages, HOLD, SEC per round, SMIN/SMAX size of change. Saves brains/<tag>_nudge_<time>.json and <tag>_nudge.json (current).
import { openGame } from '../src/browser.mjs';
import fs from 'fs';
const BASE = '.',
  rd = (f) => JSON.parse(fs.readFileSync(f));
const [base, tag, mins] = process.argv.slice(2),
  E = process.env,
  W = +(E.W || 8),
  HOLD = +(E.HOLD || 1),
  SEC = +(E.SEC || 8),
  SMIN = +(E.SMIN || 0.0005),
  SMAX = +(E.SMAX || 0.02),
  B = (n) => `${BASE}/brains/${n}.json`;
const setup = () => {
  window.N = {
    score(av, H, lim) {
      const p = POLICY.load({ action_value: av }),
        s = SIM,
        g = s.g;
      let worst = -1e9,
        t = [];
      for (let r = 0; r < 2; r++) {
        s.reset();
        let k = 0,
          i = 0,
          x = 0;
        for (; i < lim && !g.fallen && !g.jumpLanded; i++) {
          if (i % H === 0) k = p.act();
          s.step(k);
          if (i === 1100) x = s.x();
        }
        if (!g.jumpLanded || g.fallen) return null;
        t.push(s.S.n / 30);
        worst = Math.max(worst, s.S.n - 0.3 * x);
      }
      return { f: worst, t };
    },
  };
};
const pages = await Promise.all(
  [...Array(W)].map(async () => {
    const o = await openGame(['policy.js']);
    o.page.setDefaultTimeout(0);
    await o.page.evaluate(setup);
    return o;
  }),
);
const official = async (av) => {
  const { page, close } = await openGame(['policy.js']);
  try {
    await page.evaluate(setup);
    return await page.evaluate(([a, H]) => N.score(a, H, 1600), [av, HOLD]);
  } finally {
    await close();
  }
};
let cur = rd(B(base)).action_value,
  best = await official(cur),
  t0 = Date.now(),
  tries = 0,
  seed = +(E.SEED || 1),
  round = 0;
console.log('start', JSON.stringify(best));
while (Date.now() - t0 < mins * 6e4 && !fs.existsSync(BASE + '/stop')) {
  round++;
  const R = await Promise.all(
    pages.map(({ page }, i) =>
      page.evaluate(
        ([av, H, sec, f0, seed, a, b]) => {
          let z = seed % 2147483647 || 1;
          const u = () => (z = (z * 48271) % 2147483647) / 2147483647,
            gs = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
          for (let i = 0; i < 9; i++) u();
          const sd = av.map((l) => {
            let s = 0,
              n = 0;
            for (const r of l[0])
              for (const v of r) {
                s += v * v;
                n++;
              }
            return Math.sqrt(s / n);
          });
          let top = null,
            n = 0,
            fin = 0;
          const t = performance.now(),
            lim = Math.ceil(f0 + 0.3 * 1000) + 6;
          while (performance.now() - t < sec * 1e3) {
            n++;
            const s = a * Math.pow(b / a, u()),
              only = u() < 0.5 ? Math.floor(u() * av.length) : -1;
            const c = av.map((l, i) =>
              only >= 0 && only !== i
                ? l
                : [l[0].map((r) => r.map((v) => (v === 0 ? 0 : v + s * sd[i] * gs()))), l[1], ...l.slice(2)],
            );
            const q = N.score(c, H, lim);
            if (q) {
              fin++;
              if (q.f < (top ? top.f : f0) - 0.01) top = { ...q, av: c, s, only };
            }
          }
          return { top, n, fin };
        },
        [cur, HOLD, SEC, best.f, seed++ * 7919 + i * 104729, SMIN, SMAX],
      ),
    ),
  );
  tries += R.reduce((s, r) => s + r.n, 0);
  const C = R.map((r) => r.top)
      .filter(Boolean)
      .sort((a, b) => a.f - b.f)
      .slice(0, 3),
    off = await Promise.all(C.map((c) => official(c.av)));
  let w = -1;
  off.forEach((o, i) => {
    if (o && o.f < best.f - 0.01 && (w < 0 || o.f < off[w].f)) w = i;
  });
  if (w >= 0) {
    const old = Math.max(...best.t);
    best = off[w];
    cur = C[w].av;
    const T = Math.max(...best.t),
      J = JSON.stringify({ name: tag + '-' + T.toFixed(2), hold: HOLD, action_value: cur });
    fs.writeFileSync(B(tag + '_nudge'), J);
    if (T < old) fs.writeFileSync(B(`${tag}_nudge_${T.toFixed(2)}`), J);
    console.log(
      `round ${round} ${((Date.now() - t0) / 1e3).toFixed(0)}s tries ${tries} NEW ${best.t.map((x) => x.toFixed(2)).join(' ')} f ${best.f.toFixed(2)} change ${C[w].s.toFixed(4)} layer ${C[w].only}`,
    );
  } else if (round % 10 === 0)
    console.log(
      `round ${round} ${((Date.now() - t0) / 1e3).toFixed(0)}s tries ${tries} finished in time ${R.reduce((s, r) => s + r.fin, 0)}/${R.reduce((s, r) => s + r.n, 0)} best ${best.t.map((x) => x.toFixed(2)).join(' ')}`,
    );
}
await Promise.all(pages.map((p) => p.close()));
process.exit(0);
