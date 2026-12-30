"""ppo.py start_brain tag minutes : learn from every move of whole races. env W T LR ENT SCALE SEED WARM GAM TH KLT"""

import os, sys, json, time, subprocess, numpy as np, torch

nn = torch.nn
B = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
base, tag, mins = sys.argv[1], sys.argv[2], float(sys.argv[3])
e = os.environ.get
W, T, LR, ENT, SC, SEED, WARM, GAM, KLT = (
    int(e("W", 4)),
    int(e("T", 1024)),
    float(e("LR", 1e-4)),
    float(e("ENT", 0.003)),
    float(e("SCALE", 1)),
    int(e("SEED", 1)),
    int(e("WARM", 12)),
    float(e("GAM", 0.99)),
    float(e("KLT", 0.015)),
)
LAM = 0.95
torch.set_num_threads(int(e("TH", 4)))
torch.manual_seed(SEED)
D = f"{B}/runs/{tag}"
os.makedirs(D, exist_ok=True)


class Net(nn.Module):
    def __init__(s, d):
        super().__init__()
        s.l = nn.ModuleList([nn.Linear(a, b) for a, b in zip(d, d[1:])])
        s.n = nn.ModuleList([nn.LayerNorm(a, eps=1e-12) for a in d[1:-1]])

    def forward(s, x):
        for i, l in enumerate(s.l[:-1]):
            x = torch.relu(s.n[i](l(x)))
        return s.l[-1](x)


def load(f):
    J = json.load(open(f))["action_value"]
    if e("SEE") and len(J[0][0][0]) == 71:
        J[0][0] = [r + [0.0] * 6 for r in J[0][0]]
    n = Net([len(J[0][0][0])] + [len(j[0]) for j in J])
    with torch.no_grad():
        for i, j in enumerate(J):
            n.l[i].weight.copy_(torch.tensor(j[0]))
            n.l[i].bias.copy_(torch.tensor(j[1]).clamp(-1e4, 1e4))
            if i < len(J) - 1:
                n.n[i].weight.copy_(torch.tensor(j[2]))
                n.n[i].bias.copy_(torch.tensor(j[3]))
    return n


EMA = float(e("EMA", 0.97))
import copy


def dump(n):
    return [
        [l.weight.tolist(), l.bias.tolist()] + ([n.n[i].weight.tolist(), n.n[i].bias.tolist()] if i < len(n.n) else [])
        for i, l in enumerate(n.l)
    ]


HOLD = int(e("HOLD") or json.load(open(f"{B}/brains/{base}.json")).get("hold", 1))
os.environ["HOLD"] = str(HOLD)
ck = f"{D}/ck.pt"
pi = load(f"{B}/brains/{base}.json")
ND = pi.l[0].weight.shape[1]
vf = Net([ND, 256, 128, 1])
mu = sd = None
it0 = 0
best = 999
with torch.no_grad():
    pi.l[-1].weight.mul_(SC)
    pi.l[-1].bias.mul_(SC)
op = torch.optim.Adam(pi.parameters(), lr=LR, eps=1e-5)
ov = torch.optim.Adam(vf.parameters(), lr=1e-3, eps=1e-5)
av = copy.deepcopy(pi)
bs = bp = 99
if os.path.exists(ck):
    c = torch.load(ck, weights_only=False)
    pi.load_state_dict(c["pi"])
    vf.load_state_dict(c["vf"])
    op.load_state_dict(c["op"])
    ov.load_state_dict(c["ov"])
    av.load_state_dict(c.get("av", c["pi"]))
    bs, bp = c.get("bsbp", (99, 99))
    mu, sd, it0, best = c["mu"], c["sd"], c["it"], c["best"]
    bc = c.get("bc", 99)
p = subprocess.Popen(
    [e("NODE", "node"), B + "/train/ppoact.mjs", str(W), D, str(SEED + it0)],
    stdin=subprocess.PIPE,
    stdout=subprocess.PIPE,
    text=True,
    cwd=B,
)


def brain(n):
    return json.dumps({"name": tag, "hold": HOLD, "action_value": dump(n)})


def ask(c, n=None):
    open(D + "/w.json", "w").write(json.dumps(dump(n or pi)))
    p.stdin.write(c + "\n")
    p.stdin.flush()
    r = p.stdout.readline()
    if not r:
        raise SystemExit("actors stopped")
    return json.loads(r)


assert "ready" in p.stdout.readline()
BC = float(e("BC", 0))
if BC:
    print("demo moves", ask(f"demo {ND}"))
    q = json.load(open(D + "/demo.json"))
    dO = torch.tensor(q["O"]).reshape(-1, ND)
    dA = torch.tensor(q["A"])
ok = torch.ones(11, dtype=bool)
ok[[0, 7]] = False


def lp(x):
    return torch.log_softmax(pi(x).masked_fill(~ok, -1e9), 1)


def score(x):
    f = sorted(v for v in x if v)
    return sum(v or 65 for v in x) / len(x), len(f), len(x), (f[len(f) // 2] if f else 0), (f[0] if f else 0)


VS = 100.0
t0 = time.time()
it = it0
hist = []
ta = tb = 0
EV = int(e("EV", 40))
NE = int(e("NE", 12))
while True:
    if (it - it0) % EV == 0 or time.time() - t0 > mins * 60:
        r = ask(f"eval {NE} {31337+it*7}")
        s = score(r["all"])
        print(
            f'it {it} {time.time()-t0:.0f}s clean {r["clean"][0]:.2f} {r["clean"][1]:.2f} slips {s[1]}/{s[2]} mid {s[3]:.2f} best {s[4]:.2f} score {s[0]:.2f} | sampled {np.mean([h>0 for h in hist[-200:]] or [0]):.2f} fin, mid {np.median([h for h in hist[-300:] if h>0] or [0]):.2f} ent {globals().get("en",0):.3f} kl {globals().get("kl",0):.4f} ev {globals().get("ex",0):.2f} t {ta:.0f}/{tb:.0f}',
            flush=True,
        )
        J = brain(pi)
        open(f"{B}/runs/{tag}/last.json", "w").write(J)
        c = min(x or 99 for x in r["clean"])

        def keep(r, s, J, w):
            global best, bc, bp
            x = [v or 99 for v in r["clean"]]
            c = min(x)
            m = max(x)
            if s[0] < best:
                best = s[0]
                open(f"{B}/runs/{tag}/best.json", "w").write(J)
            if c < globals().get("bc", 99):
                bc = c
                [open(f"{B}/runs/{tag}/clean{q}.json", "w").write(J) for q in ("", "_%.2f" % c)]
            if m < bp:
                bp = m
                open(f"{B}/runs/{tag}/pair.json", "w").write(J)
                print(f"   best slower start {m:.2f} ({w})", flush=True)

        keep(r, s, J, "now")
        if it > it0 + WARM:
            open(f"{B}/runs/{tag}/average.json", "w").write(brain(av))
            r = ask(f"eval {NE} {31337+it*7}", av)
            s = score(r["all"])
            print(
                f'   average brain: clean {r["clean"][0]:.2f} {r["clean"][1]:.2f} slips {s[1]}/{s[2]} mid {s[3]:.2f} best {s[4]:.2f} score {s[0]:.2f}',
                flush=True,
            )
            keep(r, s, brain(av), "average")
        torch.save(
            dict(
                av=av.state_dict(),
                bsbp=(bs, bp),
                pi=pi.state_dict(),
                vf=vf.state_dict(),
                op=op.state_dict(),
                ov=ov.state_dict(),
                mu=mu,
                sd=sd,
                it=it,
                best=best,
                bc=globals().get("bc", 99),
            ),
            ck,
        )
        if time.time() - t0 > mins * 60 or os.path.exists(B + "/stop"):
            break
    a = time.time()
    hist += ask(f"go {T}")
    ta += time.time() - a
    a = time.time()
    O = torch.from_numpy(np.fromfile(D + "/O.bin", dtype=np.float32).reshape(W, T, ND).copy())
    A = torch.from_numpy(np.fromfile(D + "/A.bin", dtype=np.float32).reshape(W, T, 4).copy())
    E = torch.from_numpy(np.fromfile(D + "/E.bin", dtype=np.float32).reshape(W, 1, ND).copy())
    if mu is None:
        mu = O.mean((0, 1))
        sd = O.std((0, 1)) + (0.05 if ND > 71 else 1e-3)
    X = torch.cat([O, E], 1)
    with torch.no_grad():
        V = vf(((X - mu) / sd).clamp(-8, 8))[..., 0] * VS
    act, ol, rw, d = A[..., 0].long(), A[..., 1], A[..., 2], A[..., 3]
    adv = torch.zeros(W, T)
    g = torch.zeros(W)
    for t in reversed(range(T)):
        nx = torch.where(d[:, t] == 1, torch.tensor(-10.0), torch.where(d[:, t] == 2, V[:, t], V[:, t + 1]))
        g = rw[:, t] + GAM * nx - V[:, t] + GAM * LAM * (d[:, t] == 0) * g
        adv[:, t] = g
    ret = (adv + V[:, :T]).reshape(-1)
    ex = float(1 - (ret - V[:, :T].reshape(-1)).var() / ret.var())
    o = O.reshape(-1, ND)
    act = act.reshape(-1)
    ol = ol.reshape(-1)
    ad = adv.reshape(-1)
    ad = ((ad - ad.mean()) / (ad.std() + 1e-6)).clamp(-4, 4)
    n = len(o)
    MB = max(512, n // 8)
    stop = False
    frozen = it < WARM
    for ep in range(4):
        for j in torch.randperm(n).split(MB):
            lv = ((vf(((o[j] - mu) / sd).clamp(-8, 8))[:, 0] - ret[j] / VS) ** 2).mean()
            ov.zero_grad()
            lv.backward()
            nn.utils.clip_grad_norm_(vf.parameters(), 1.0)
            ov.step()
            if frozen or stop:
                continue
            l = lp(o[j])
            q = l.gather(1, act[j, None])[:, 0]
            rt = (q - ol[j]).exp()
            H = -(l.exp() * l.clamp(min=-50)).sum(1).mean()
            loss = -torch.min(rt * ad[j], rt.clamp(0.8, 1.2) * ad[j]).mean() - ENT * H
            if BC:
                jj = torch.randint(len(dA), (512,))
                loss = loss + BC * nn.functional.nll_loss(lp(dO[jj] + torch.randn(512, ND) * 0.01), dA[jj])
            op.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(pi.parameters(), 0.5)
            op.step()
            en = float(H.detach())
            kl = float((rt - 1 - (q - ol[j])).mean().detach())
            if kl > KLT * 1.5:
                stop = True
    with torch.no_grad():
        for u, v in zip(av.parameters(), pi.parameters()):
            u.lerp_(v, 1 - EMA if not frozen else 1.0)
    it += 1
    tb += time.time() - a
p.stdin.write("quit\n")
p.stdin.flush()
