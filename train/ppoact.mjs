// actor pool for ppo.py. usage: ppoact.mjs W dir seed ; commands on stdin: "go T" | "eval R salt" ; weights in dir/w.json
import { openGame } from '../src/browser.mjs';
import fs from 'fs';
import readline from 'readline';
const [W, D, seed0] = process.argv.slice(2),
  HOLD = +(process.env.HOLD || 1),
  REP = +(process.env.REP || 0),
  RA = +(process.env.RA || 380),
  RB = +(process.env.RB || 750),
  DP = +(process.env.DP || 0);
const DEMOS = DP || process.env.BC ? fs.readdirSync('races').map((f) => JSON.parse(fs.readFileSync('races/' + f))) : [];
const G = await Promise.all([...Array(+W).keys()].map(() => openGame(['policy.js'])));
await Promise.all(
  G.map(({ page }, i) => {
    page.setDefaultTimeout(0);
    return page.evaluate(
      ([seed, HD, REP, RA, RB, DP, DEMOS]) => {
        const s = SIM,
          g = s.g,
          K = [3, 5, 9, 1, 6, 10, 2, 12, 4, 8, 0],
          BAD = [0, 7];
        let z = seed;
        const rnd = () => {
          z = (z * 1103515245 + 12345) % 2147483648;
          return z / 2147483648;
        };
        for (let i = 0; i < 9; i++) rnd();
        let L = null;
        const fw = (h) => {
          for (let n = 0; n < L.length; n++) {
            const l = L[n],
              out = new Float64Array(l.r);
            for (let i = 0; i < l.r; i++) {
              let q = l.b[i];
              const o = i * l.c;
              for (let j = 0; j < l.c; j++) q += l.w[o + j] * h[j];
              out[i] = q;
            }
            if (n < L.length - 1) {
              let m = 0,
                v = 0;
              for (const x of out) m += x;
              m /= l.r;
              for (const x of out) v += (x - m) ** 2;
              v = Math.sqrt(v / l.r + 1e-12);
              for (let j = 0; j < l.r; j++) out[j] = Math.max(0, ((out[j] - m) / v) * l.g[j] + l.s[j]);
            }
            h = out;
          }
          for (const a of BAD) h[a] = -1e9;
          return h;
        };
        const start = () => {
          s.reset();
          const w = rnd() < 0.5 ? 0 : Math.floor(rnd() * 4);
          for (let i = 0; i < w; i++) s.step(0);
        };
        let live = false,
          sn = null,
          left = 0,
          at = 1e9,
          part = false;
        const fresh = () => {
          if (DP && rnd() < DP) {
            s.reset();
            const d = DEMOS[Math.floor(rnd() * DEMOS.length)],
              n = 500 + Math.floor(rnd() * 520);
            for (let i = 0; i < n && !g.fallen; i++) s.step(d[i]);
            if (g.fallen) start();
            else {
              sn = null;
              part = true;
              at = 1e9;
              left = 0;
              return;
            }
          } else start();
          sn = null;
          part = false;
          at = REP ? RA + rnd() * (RB - RA) : 1e9;
          left = REP;
        };
        window.P = {
          demo(w) {
            const n = (v) => (v & 1 ? 1 : v & 2 ? 2 : 0) | (v & 4 ? 4 : v & 8 ? 8 : 0),
              O = [],
              A = [];
            for (const d of DEMOS)
              for (let t = 0; t < 2; t++) {
                s.reset();
                const o = [],
                  c = [];
                let f = 0;
                for (const v of d) {
                  o.push(...POLICY.see(w));
                  c.push(K.indexOf(n(v)));
                  s.step(v);
                  if (g.fallen) {
                    f = 1;
                    break;
                  }
                }
                if (!f && g.jumpLanded) {
                  O.push(...o);
                  A.push(...c);
                }
              }
            return { O, A };
          },
          set(a) {
            L = a.map(([w, b, gg, ss]) => ({ r: w.length, c: w[0].length, w: Float64Array.from(w.flat()), b, g: gg, s: ss }));
          },
          go(T) {
            const ND = L[0].c;
            if (!live) {
              fresh();
              live = true;
            }
            const O = new Float32Array(T * ND),
              A = new Float32Array(T * 4),
              res = [];
            const O2 = new Float32Array(ND);
            for (let t = 0; t < T; t++) {
              if (!sn && s.x() > at) sn = s.snap();
              const o = POLICY.see(L[0].c);
              O.set(o, t * ND);
              const h = fw(o);
              let m = -1e30;
              for (const x of h) m = Math.max(m, x);
              let Z = 0;
              const p = [];
              for (let i = 0; i < 11; i++) {
                p[i] = Math.exp(h[i] - m);
                Z += p[i];
              }
              let u = rnd() * Z,
                a = 0;
              for (; a < 10; a++) {
                u -= p[a];
                if (u < 0) break;
              }
              if (p[a] === 0) a = h.indexOf(m);
              const x0 = s.x();
              for (let i = 0; i < HD && !g.fallen && !g.jumpLanded; i++) s.step(K[a]);
              const d = g.fallen ? 1 : g.jumpLanded ? 2 : s.S.n > 3600 ? 2 : 0;
              A[t * 4] = a;
              A[t * 4 + 1] = Math.log(p[a] / Z);
              A[t * 4 + 2] = s.x() - x0;
              A[t * 4 + 3] = d;
              if (d) {
                if (!part) res.push(g.jumpLanded && !g.fallen ? s.S.n / 30 : -s.x() / 10);
                if (sn && left > 0) {
                  left--;
                  part = true;
                  s.restore(sn);
                } else fresh();
              }
            }
            O2.set(POLICY.see(L[0].c));
            const B = (a) => {
              const u = new Uint8Array(a.buffer);
              let q = '';
              for (let i = 0; i < u.length; i += 32768) q += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
              return btoa(q);
            };
            return { O: B(O), A: B(A), E: B(O2), res };
          },
          ev(R, salt, me) {
            live = false;
            let y = salt;
            const rr = () => {
              y = (y * 1103515245 + 12345) % 2147483648;
              return y / 2147483648;
            };
            for (let i = 0; i < 9; i++) rr();
            const o = [];
            for (let t = 0; t < R; t++) {
              const clean = me === 0 && t < 2;
              s.reset();
              const sl = {};
              if (!clean) for (let q = 0; q < 1 + (t % 4); q++) sl[Math.floor(rr() * 1200)] = K[Math.floor(rr() * 11)];
              let k = 0,
                i = 0;
              for (; i < 2400 && !g.fallen && !g.jumpLanded; i++) {
                if (i % HD === 0) {
                  const h = fw(POLICY.see(L[0].c));
                  let a = 0;
                  for (let j = 1; j < 11; j++) if (h[j] > h[a]) a = j;
                  k = K[a];
                }
                s.step(i in sl ? sl[i] : k);
              }
              o.push(g.jumpLanded && !g.fallen ? s.S.n / 30 : 0);
            }
            return o;
          },
        };
      },
      [(+seed0 * 1000 + i) * 7919 + 13, HOLD, REP, RA, RB, DP, DEMOS],
    );
  }),
);
console.log('ready');
const rl = readline.createInterface({ input: process.stdin });
for await (const line of rl) {
  const [c, x, y] = line.trim().split(' ');
  if (c === 'quit') break;
  const w = JSON.parse(fs.readFileSync(D + '/w.json'));
  await Promise.all(G.map(({ page }) => page.evaluate((a) => P.set(a), w)));
  if (c === 'demo') {
    const r = await G[0].page.evaluate((w) => P.demo(w), +x);
    fs.writeFileSync(D + '/demo.json', JSON.stringify(r));
    console.log(r.A.length);
    continue;
  }
  if (c === 'go') {
    const r = await Promise.all(G.map(({ page }) => page.evaluate((T) => P.go(T), +x)));
    for (const k of 'OAE') fs.writeFileSync(`${D}/${k}.bin`, Buffer.concat(r.map((q) => Buffer.from(q[k], 'base64'))));
    console.log(JSON.stringify(r.flatMap((q) => q.res)));
  } else {
    const clean = async () => {
      const { page, close } = await openGame(['policy.js']);
      try {
        return await page.evaluate(
          ([w, H]) => {
            const p = POLICY.load({ action_value: w }),
              o = [];
            for (let t = 0; t < 2; t++) {
              const q = POLICY.race(p, H, 2400);
              o.push(q.finished && !SIM.g.fallen ? q.updates / 30 : 0);
            }
            return o;
          },
          [w, HOLD],
        );
      } finally {
        await close();
      }
    };
    const [c, ...r] = await Promise.all([
      clean(),
      ...G.map(({ page }, i) => page.evaluate(([R, s, i]) => P.ev(R, s, i), [+x, +y + i * 7919, i + 1])),
    ]);
    console.log(JSON.stringify({ clean: c, all: r.flat() }));
  }
}
await Promise.all(G.map((q) => q.close()));
process.exit(0);
