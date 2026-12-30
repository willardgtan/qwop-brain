// nudge2.mjs brain1,brain2 tag minutes : like nudge.mjs, but every page follows its own line of brains, sometimes accepts a slightly slower one, and uses much smaller changes too.
// env W HOLD SEC SMIN SMAX TEMP(updates) MIG(rounds between copies of the best line to the worst) SEED
import { openGame } from '../src/browser.mjs';
import fs from 'fs';
const BASE = '.',
  rd = (f) => JSON.parse(fs.readFileSync(f));
const [bases, tag, mins] = process.argv.slice(2),
  E = process.env,
  W = +(E.W || 8),
  HOLD = +(E.HOLD || 1),
  SEC = +(E.SEC || 10),
  SMIN = +(E.SMIN || 1e-6),
  SMAX = +(E.SMAX || 0.01),
  TEMP = +(E.TEMP || 1.5),
  MIG = +(E.MIG || 12),
  B = (n) => `${BASE}/brains/${n}.json`;
const setup = () => {
  const s = SIM,
    g = s.g;
  let C = null,
    z = 1;
  const u = () => (z = (z * 48271) % 2147483647) / 2147483647,
    gs = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
  const race = (p, H, lim, ref) => {
    s.reset();
    let k = 0,
      i = 0,
      x = 0;
    const xs = [];
    for (; i < lim && !g.fallen && !g.jumpLanded; i++) {
      if (i % H === 0) k = p.act();
      s.step(k);
      if (i === 1100) x = s.x();
      if (i % 200 === 199) {
        xs.push(s.x());
        if (ref && s.x() < (ref[xs.length - 1] || 0) - 45) return null;
      }
    }
    return g.jumpLanded && !g.fallen ? { f: s.S.n - 0.3 * x, t: s.S.n / 30, xs } : null;
  };
  const score = (av, H, lim, cut, ref) => {
    const p = POLICY.load({ action_value: av }),
      a = race(p, H, lim, ref);
    if (!a || a.f > cut) return null;
    const b = race(p, H, lim, ref);
    if (!b || b.f > cut) return null;
    return { f: Math.max(a.f, b.f), t: [a.t, b.t], xs: a.xs };
  };
  window.N = {
    seed(q) {
      z = (q % 2147483646) + 1;
      for (let i = 0; i < 9; i++) u();
    },
    set(av, H) {
      const q = score(av, H, 1600, 1e9);
      C = q ? { ...q, av } : null;
      return q && { f: q.f, t: q.t };
    },
    go(H, sec, a, b, T) {
      let top = null,
        n = 0,
        better = 0;
      const t0 = performance.now();
      while (performance.now() - t0 < sec * 1e3) {
        n++;
        const e = a * Math.pow(b / a, u()),
          only = u() < 0.6 ? Math.floor(u() * C.av.length) : -1,
          cut = C.f - T * Math.log(u());
        const c = C.av.map((l, i) => {
          if (only >= 0 && only !== i) return l;
          let q = 0,
            m = 0;
          for (const r of l[0])
            for (const v of r) {
              q += v * v;
              m++;
            }
          const d = e * Math.sqrt(q / m);
          return [l[0].map((r) => r.map((v) => (v === 0 ? 0 : v + d * gs()))), l[1], ...l.slice(2)];
        });
        const q = score(c, H, Math.ceil(C.t[0] * 30) + 60, cut, C.xs);
        if (q) {
          if (q.f < C.f - 0.01) better++;
          C = { ...q, av: c, s: e };
          if (!top || q.f < top.f) top = C;
        }
      }
      return { top: top && { f: top.f, t: top.t, av: top.av, s: top.s }, n, better, f: C.f };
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
    return await page.evaluate(([a, H]) => N.set(a, H), [av, HOLD]);
  } finally {
    await close();
  }
};
const names = bases.split(','),
  A = names.map((n) => rd(B(n)).action_value);
let best = null,
  cur = null;
for (let i = 0; i < A.length; i++) {
  const o = await official(A[i]);
  console.log('start', names[i], JSON.stringify(o));
  if (o && (!best || o.f < best.f)) {
    best = o;
    cur = A[i];
  }
}
await Promise.all(
  pages.map(({ page }, i) =>
    page.evaluate(
      ([a, H, q]) => {
        N.seed(q);
        return N.set(a, H);
      },
      [A[i % A.length], HOLD, +(E.SEED || 1) * 7919 + i * 104729],
    ),
  ),
);
const t0 = Date.now(),
  sec = () => ((Date.now() - t0) / 1e3).toFixed(0);
let tries = 0,
  round = 0;
const temps = pages.map((_, i) => (i % 4 === 0 ? 1e-3 : (TEMP * (i % 4)) / 2));
while (Date.now() - t0 < mins * 6e4 && !fs.existsSync(BASE + '/stop')) {
  round++;
  const R = await Promise.all(
    pages.map(({ page }, i) => page.evaluate(([H, s, a, b, T]) => N.go(H, s, a, b, T), [HOLD, SEC, SMIN, SMAX, temps[i]])),
  );
  tries += R.reduce((s, r) => s + r.n, 0);
  const c = R.map((r) => r.top)
      .filter((q) => q && q.f < best.f - 0.01)
      .sort((a, b) => a.f - b.f)
      .slice(0, 2),
    off = await Promise.all(c.map((q) => official(q.av)));
  off.forEach((o, i) => {
    if (o && o.f < best.f - 0.01) {
      const old = Math.max(...best.t),
        T = Math.max(...o.t);
      best = o;
      cur = c[i].av;
      const J = JSON.stringify({ name: tag + '-' + T.toFixed(2), hold: HOLD, action_value: cur });
      fs.writeFileSync(B(tag + '_nudge'), J);
      if (T < old) fs.writeFileSync(B(`${tag}_nudge_${T.toFixed(2)}`), J);
      console.log(
        `round ${round} ${sec()}s tries ${tries} NEW ${o.t.map((x) => x.toFixed(2)).join(' ')} f ${o.f.toFixed(2)} change ${c[i].s.toExponential(1)}`,
      );
    }
  });
  if (round % MIG === 0) {
    let w = 0;
    R.forEach((r, i) => {
      if (r.f > R[w].f) w = i;
    });
    await pages[w].page.evaluate(([a, H]) => N.set(a, H), [cur, HOLD]);
  }
  if (round % 6 === 0)
    console.log(
      `round ${round} ${sec()}s tries ${tries} lines ${R.map((r) => r.f.toFixed(1)).join(' ')} better ${R.reduce((s, r) => s + r.better, 0)} best ${best.t.map((x) => x.toFixed(2)).join(' ')}`,
    );
}
await Promise.all(pages.map((p) => p.close()));
process.exit(0);
