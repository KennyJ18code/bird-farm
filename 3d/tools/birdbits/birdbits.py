"""
  birdbits.py : SCULPTING BIRD FACES, COMBS, BEAKS AND FEET
  The game builds each bird's body from its genes. These are the fancy parts that get stuck on: every one is
  measured in millimeters on a standard hen's head (50 wide, 56 high, 66 long, from the middle), and the game
  stretches it to fit.        blender -b -P birdbits.py
"""
import sys, json; sys.path.insert(0, "."); from tube import *
U = 0.005; HW, HH, HL = 50, 56, 66      # 1 mm of bird = 0.005 in the clay
mm = lambda *p: np.array(p, float) * U
def egg(c, r, k=3, op="add", turn=None): return Egg(mm(*c), mm(*r), "p", k * U, op, turn)
def stick(a, b, r1, r2, k=3, op="add"): return Cone(mm(*a), mm(*b), r1 * U, r2 * U, "p", k * U, op)
def tube(rows, k=3, sq=2.1): R = refine(rows, 4) * U; return Loft(np.stack([R[:, 0] * 0, R[:, 0], R[:, 1]], 1), np.maximum(R[:, 2], 0.0032), np.maximum(R[:, 3], 0.0032), np.maximum(R[:, 4], 0.0032), "p", k * U, sq)
both = lambda f: f(1) + f(-1)
HEAD = egg((0, 0, 0), (HW, HH, HL)); P0 = {}
def part(name, shapes, lo, hi, want, step=0.9, cut=None, rough=0.0, hide=None, t=None, uv=None, warp=None): P0[name] = dict(shapes=shapes, lo=lo, hi=hi, want=want, step=step, cut=cut, rough=rough, hide=hide, t=t, uv=uv)
E = (43, 12.3, 19.8)      # where the eye goes
lids = lambda q, k=3, out=11.5: [egg((q * (E[0] - 1), E[1] + 1, E[2]), (out, 14.5, 16.5), k), egg((q * (E[0] + 15), E[1] - 0.6, E[2] + 0.4), (17, 10.6, 12.4), 1.6, "cut", rot("x", 0.12))]
# --- the bare red face: a thin layer over the head, only around the eye, cheek and beak ---
def face(P):
    A = P.copy(); A[..., 0] = np.abs(A[..., 0]); d = HEAD.d(P) - 3.2 * U; r = 9.0
    for c, q in (((44, 6, 24), (34, 30, 31)), ((26, -8, 50), (30, 25, 22)), ((44, -12, 4), (28, 20, 17)), ((10, 4, 62), (22, 20, 14))): r = smin(r, egg(c, q).d(A), 6 * U)
    return smax(d, r, 7 * U)
inside = lambda P: HEAD.d(P) < -2.2 * U
part("face", [Fn(face, (mm(-60, -60, -40), mm(60, 60, 80)), "p", 0.01)] + both(lids), (-62, -50, -30), (62, 50, 84), 900, rough=1.3, hide=inside)
part("eyering", both(lambda q: lids(q, 1, 9.5)), (-62, -12, -8), (62, 36, 46), 260, hide=inside)
# --- beaks (measured from the beak's own root) ---
beak = tube([(2, -22, 24, 21, 10), (2, -5, 22, 19, 8), (2, 12, 18.5, 16, 6.5), (1, 28, 14, 13, 6), (-2, 44, 9.5, 9.5, 6), (-7, 56, 5, 6, 5.5), (-13, 63, 2, 2.5, 3)])
part("beak", [beak, stick((0, 17, -5), (0, 3, 46), 4, 2, 7)] + both(lambda q: [egg((q * 14, 9, 12), (6, 5, 9), 4), egg((q * 19, 9, 15), (6, 2.2, 5.5), 1.5, "cut", rx(0.25))]), (-28, -20, -26), (28, 28, 68), 420, t=beak)
jaw = tube([(-9, -22, 19, 8, 9), (-9, 8, 15, 5, 8), (-8, 28, 10, 4, 6), (-8, 42, 5, 3, 4), (-8, 50, 1.5, 1, 1.5)]); part("jaw", [jaw], (-24, -24, -26), (24, 4, 54), 160, t=jaw)
bill = tube([(10, -25, 27, 24, 12), (5, 0, 26, 18, 9), (1, 20, 25.5, 11, 7), (-3, 42, 28.5, 7.5, 6), (-5, 62, 31.5, 6.5, 5), (-7, 76, 27, 5.5, 4.5), (-9, 85, 15, 3.5, 3.5)], sq=2.4)
part("duckbill", [bill, egg((0, -6, 82), (8, 5, 8), 3)] + both(lambda q: [egg((q * 11, 14, 12), (7, 5, 9), 4), egg((q * 14, 18, 13), (4.5, 5, 5.5), 1.5, "cut", rx(0.3)), stick((q * 25, 0, -5), (q * 30, -6, 60), 1.6, 1.2, 2, "cut")]), (-36, -18, -28), (36, 38, 92), 520, t=bill)
part("duckjaw", [jaw := tube([(-9, -20, 22, 8, 8), (-11, 20, 21, 4, 6), (-12, 55, 24, 3, 4), (-12, 74, 13, 2, 3)], sq=2.4)], (-30, -24, -25), (30, 4, 82), 160, t=jaw)
bill = tube([(8, -25, 25, 30, 14), (4, 0, 23.5, 25, 13), (0, 22, 20, 17, 10), (-4, 45, 17, 11, 8), (-7, 65, 14.5, 8, 6), (-10, 77, 8, 5, 5)])
part("goosebill", [bill, egg((0, -8, 74), (8, 6, 7), 3)] + both(lambda q: [egg((q * 14, 11, 20), (6, 6, 11), 4), egg((q * 20, 12, 21), (6, 2.6, 6.5), 1.5, "cut", rx(0.3)), stick((q * 23, -5, 0), (q * 16, -10, 58), 1.8, 1.2, 2, "cut")]), (-30, -20, -28), (30, 42, 84), 480, t=bill)
part("goosejaw", [jaw := tube([(-14, -20, 19, 8, 9), (-15, 20, 16, 5, 8), (-16, 50, 13, 4, 6), (-15, 68, 6, 2, 3)])], (-24, -30, -25), (24, 0, 76), 150, t=jaw)
bill = tube([(-6, 22, 24, 24, 24), (-9, 50, 20, 20, 20), (-20, 76, 18, 19, 18), (-45, 95, 15, 18, 16), (-70, 102, 10, 12, 11), (-92, 99, 4, 4, 4)])
part("flambill", [bill] + both(lambda q: [egg((q * 19, 2, 48), (5, 2.2, 9), 1.5, "cut", rx(0.3))]), (-30, -102, 10), (30, 24, 124), 460, step=1.0, t=bill)
part("flamjaw", [jaw := tube([(-25, 22, 17, 11, 11), (-34, 48, 16, 13, 13), (-50, 66, 13, 11, 11), (-72, 78, 5, 5, 5)])], (-22, -84, 8), (22, -6, 88), 170, t=jaw)
# --- combs ---
def blade(spine, points, tail, base, lean=1.5):      # a flat comb cut out like a cookie, thick at the bottom and thin at the tips
    def f(P):
        z, y = P[..., 2], P[..., 1]; d = np.full(z.shape, 9.0, f32)
        def c2(a, b, r1, r2, k): nonlocal d; a, b = mm(*a), mm(*b); D = b - a; t = np.clip(((z - a[0]) * D[0] + (y - a[1]) * D[1]) / (D @ D), 0, 1); d = smin(d, np.sqrt((z - a[0] - t * D[0]) ** 2 + (y - a[1] - t * D[1]) ** 2) - (r1 + (r2 - r1) * t) * U, k * U)
        for (a, r), (b, q) in zip(spine, spine[1:]): c2(a, b, r, q, 5)
        for a, b, r1, r2 in points: c2(a, b, r1, r2, 9)
        c2(*tail, 10); th = (base + (3.0 - base) * ss(38 * U, 100 * U, y)) * U; wave = lean * U * np.sin(z / U * 0.07 + y / U * 0.03); return smax(d, np.abs(P[..., 0] - wave * ss(50 * U, 110 * U, y)) - th, 5 * U)
    return [Fn(f, (mm(-16, 0, -110), mm(16, 140, 80)), "p", 0.01)]
part("comb_hen", blade([((53, 26), 9), ((28, 48), 13), ((-8, 52), 14), ((-34, 42), 12)], [((49, 42), (60, 62), 12, 4.7), ((33, 54), (43, 86), 14, 4.7), ((12, 60), (17, 98), 15, 4.7), ((-10, 62), (-13, 96), 15, 4.7), ((-30, 56), (-42, 82), 14, 4.7)], ((-30, 44), (-60, 47), 13, 6.2), 8), (-16, 8, -72), (16, 106, 74), 620, rough=0.7, hide=inside)
part("comb_roo", blade([((53, 24), 10), ((26, 50), 17), ((-10, 54), 19), ((-45, 42), 17)], [((50, 44), (67, 74), 14, 5.2), ((33, 60), (47, 112), 17, 5.2), ((11, 66), (15, 134), 18, 5.2), ((-15, 68), (-22, 130), 18, 5.2), ((-38, 62), (-58, 106), 17, 5.2)], ((-42, 46), (-92, 56), 19, 7.2), 10, 2.5), (-16, 4, -104), (16, 144, 80), 760, step=1.0, rough=0.9, hide=inside)
top = lambda a, lift=0: (math.cos(a) * (HH + lift), math.sin(a) * (HL + lift))
part("comb_pea", [egg((x, *top(a, -1 if x else 2)), (6.5, 8.5 if x else 12, 9.5), 4, turn=rx(a)) for x in (-12, 0, 12) for a in np.linspace(-0.3, 1.08, 6)], (-24, 10, -36), (24, 80, 76), 620, rough=0.5, hide=inside)
R = np.random.default_rng(6); nubs = []
for i in range(46): a, b = R.uniform(0, 6.28), math.sqrt(R.random()) * 0.93; nubs.append(egg((math.sin(a) * b * 24, 62 + 13 * math.sqrt(1 - b * b) - (math.cos(a) * b * 38 + 12) * 0.28, 14 + math.cos(a) * b * 38), (3.4, 3.6, 3.4), 2))
part("comb_rose", [egg((0, 56, 14), (25, 16, 42), 4, turn=rx(0.28)), stick((0, 62, -14), (0, 72, -58), 14, 8, 10), stick((0, 72, -58), (0, 78, -88), 8, 1.5, 5)] + nubs, (-32, 20, -96), (32, 92, 66), 980, rough=0.5, hide=inside)
part("comb_walnut", [egg((0, 47, 32), (23, 17, 26), 4, turn=rx(0.55))] + [egg((R.uniform(-17, 17), 58 + R.uniform(-3, 2) - 0, 30 + R.uniform(-20, 18)), (R.uniform(5, 8), 6, R.uniform(5, 8)), 2.5) for _ in range(15)] + [stick((0, 66, 8), (0, 60, 58), 2, 2, 3, "cut")], (-32, 20, -4), (32, 78, 68), 520, rough=0.8, hide=inside)
part("comb_v", both(lambda q: [stick((q * 6, 46, 40), (q * 15, 76, 38), 9.5, 7, 6), stick((q * 15, 76, 38), (q * 31, 102, 24), 7, 1.8, 6)]) + [egg((0, 46, 42), (15, 10, 14), 6)], (-40, 26, 10), (40, 110, 62), 420, rough=0.4, hide=inside)
# --- wattles and earlobes (measured from where they hang) ---
part("wattle", [egg((0, -12, 0), (6, 15, 10), 3), egg((1, -36, 1), (5.5, 24, 17), 12), egg((7, -38, 2), (4, 15, 8), 5, "cut"), egg((0, -50, 0), (4.5, 12, 14), 8)], (-10, -66, -22), (12, 6, 22), 260, rough=0.9)
part("lobe", [egg((0, 0, 0), (6, 14, 10.5), 3), egg((1.5, -6, 1), (5.5, 9, 9), 4), egg((7, 2, 1), (2.5, 7, 4), 3, "cut")], (-9, -18, -13), (10, 17, 13), 120, rough=0.5)
# --- a turkey's snood: the floppy thing that hangs over his beak (measured from the middle of a turkey's head) ---
Q = [((0, 20, 44), 9), ((3, 26, 58), 9.5), ((10, 18, 72), 9), ((16, -4, 76), 8.2), ((18, -34, 74), 8.4), ((19, -62, 69), 7.8), ((19, -80, 66), 4)]
part("snood", [stick(a, b, r, q, 4) for (a, r), (b, q) in zip(Q, Q[1:])] + [egg((18 + R.uniform(-5, 5), y, 74 + R.uniform(-5, 5)), (4, 3, 4), 2) for y in range(-72, 16, 6)] + [stick((8, y, 82), (30, y + 2, 78), 1.2, 1.2, 2.5, "cut") for y in range(-66, 8, 9)], (-14, -90, 30), (36, 42, 92), 360, rough=0.6)
# --- feet: three toes forward, one back, each with pads and a curved claw ---
TOES = [(0, 1), (0.52, 0.86), (-0.52, 0.86), (math.pi - 0.2, 0.42)]
def toe(a, k, y0=8.5):
    L = 84 * k; at = lambda t, y: (math.sin(a) * L * t, y, math.cos(a) * L * t); th = 1 if k > 0.5 else 0.85; S = [stick(at(0.0, y0 + 3), at(0.5, y0 - 0.5), 10 * th, 7.4 * th, 5), stick(at(0.5, y0 - 0.5), at(1, 6.3), 7.4 * th, 5.4 * th, 2.5)]
    for t, r in ((0.3, 8.4), (0.6, 7.4), (0.86, 6.6)): S.append(egg(at(t, 6.6 - t), (r * th, 6.2 - t * 0.6, r * 1.25 * th), 3, turn=rot("y", a)))
    return S
def claw(a, k): L = 84 * k; at = lambda d, y: (math.sin(a) * (L + d), y, math.cos(a) * (L + d)); return [stick(at(-3, 7), at(8, 7), 4.6, 3.4, 2), stick(at(8, 7), at(19, 1.4), 3.4, 0.9, 3)]
ANKLE = [egg((0, 10, 0), (14.5, 10, 14.5), 6), stick((0, 11, -1), (0, 30, -3), 13, 12, 5)]
def web(P):
    a = np.arctan2(P[..., 0], P[..., 2]); r = np.hypot(P[..., 0], P[..., 2]); R_ = 84 * U * (0.9 - 0.15 * np.sin(np.clip(np.abs(a) / 0.52, 0, 1) * math.pi) ** 2); side = r * np.sin(np.clip(np.abs(a) - 0.52, -1, 1.5)); side = np.where(np.abs(a) > 1.6, 1, side); return smax(smax(r - R_, side, 2 * U), np.abs(P[..., 1] - 5.5 * U) - 1.9 * U, 2 * U)
WEB = [Fn(web, (mm(-70, -2, -20), mm(70, 14, 90)), "p", 4 * U)]
def footuv(p):      # rows of scales that run along each toe
    best = np.full(len(p), 1e9); al = np.zeros(len(p)); an = np.zeros(len(p))
    for a, k in TOES + [(math.pi - 0.95, 0.4)]: D = np.array([math.sin(a), math.cos(a)]); s = p[:, 0] * D[0] + p[:, 2] * D[1]; l = p[:, 0] * D[1] - p[:, 2] * D[0]; e = np.hypot(l, np.minimum(s, 0)); m = e < best; best[m] = e[m]; al[m] = s[m]; an[m] = (np.abs(np.arctan2(l, p[:, 1] - 7)) / math.pi)[m]
    return np.stack([an * 3, al * 0.062], 1)
toes = [s for a, k in TOES for s in toe(a, k, 8.5 if k > 0.5 else 13)]; claws = [s for a, k in TOES for s in claw(a, k)]
part("foot", ANKLE + toes, (-52, -2, -48), (52, 34, 96), 900, uv=footuv); part("claws", claws, (-60, -2, -60), (60, 14, 108), 300, step=0.8)
part("webfoot", ANKLE + toes + WEB, (-52, -2, -48), (52, 34, 96), 900, uv=footuv)
a = math.pi - 0.95; part("toe5", toe(a, 0.4, 16), (-6, -2, -32), (44, 30, 12), 150, uv=footuv); part("claw5", claw(a, 0.4), (16, -2, -44), (52, 14, -10), 70, step=0.8)

def build(name):
    q = P0[name]; g = Grid(mm(*q["lo"]), mm(*q["hi"]), q["step"] * U); g.mix(q["shapes"])
    if q["rough"]: P = g.spots((slice(None),) * 3); near = np.abs(g.v) < 4 * U; g.v[near] -= (q["rough"] * U * (0.6 * noise(P[near], 42) + 0.5 * noise(P[near], 85, 2))).astype(f32)      # skin is never perfectly smooth
    o = g.mesh(name); put(o, soften(o, co(o), 2, 0.5)); P = co(o); bend = np.linalg.norm(g.slope(P, 1.5 * U) - soften(o, g.slope(P, 1.5 * U), 4), axis=1); lo = lighter(o, q["want"], np.clip(0.1 + 1.6 * bend, 0, 1)); p = co(lo); ix = tris(lo)
    block = [lo]; n = g.slope(p, 1.2 * U); ao = soften(lo, shade(p, n, tree(block), 32, 24 * U)[:, None], 1, 0.5)[:, 0]
    if q["hide"]: h = q["hide"](p.astype(f32)); ix = ix[~h[ix].all(1)]; used = np.unique(ix); mp = np.zeros(len(p), int); mp[used] = np.arange(len(used)); p, n, ao, ix = p[used], n[used], ao[used], mp[ix]
    fn = np.cross(p[ix[:, 1]] - p[ix[:, 0]], p[ix[:, 2]] - p[ix[:, 0]])
    if (fn * n[ix].mean(1)).sum(1).mean() < 0: ix = ix[:, ::-1]
    t = q["t"].both(p.astype(f32))[1] / (len(q["t"].c) - 1) if q["t"] else np.clip((p[:, 1] - p[:, 1].min()) / np.ptp(p[:, 1]), 0, 1); pm = p / U; uv = q["uv"](pm) if q["uv"] else np.stack([pm[:, 2] * 0.075, pm[:, 1] * 0.075], 1)
    say(name, len(ix), "triangles"); return dict(p=pm, n=n, ao=ao, t=t, uv=uv, ix=ix), lo
if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True); A = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []; want = A[0].split(",") if A else list(P0); D = {}
    for n in want:
        if n == "look": continue
        D[n], o = build(n); bpy.data.objects.remove(o)
    np.savez("out/bits_" + (A[1] if len(A) > 1 else "all") + ".npz", **{f"{n}.{k}": v for n in D for k, v in D[n].items()})
