"""
  beasts.py : SCULPTING THE FARM ANIMALS
  shapes.json has the measurements the game uses. This wraps them in real muscles, bones, hooves and
  faces, melts it all together, and saves a light copy.     blender -b -P beasts.py -- KIND [look]
"""
import sys, json; sys.path.insert(0, "."); from clay import *
ALL = json.load(open("shapes.json"))
def cat(a, b, c, d, t): return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
def refine(R, sub=3):
    R = np.array(R, float); out = []
    for i in range(len(R) - 1):
        for s in range(sub): out.append(cat(R[max(0, i - 1)], R[i], R[i + 1], R[min(len(R) - 1, i + 2)], s / sub))
    return np.array(out + [R[-1]])
class Loft(Shape):      # a tube through rings. c: middle (x, y, z), w: half width, u: how far up, d: how far down. ahead: legs measure front and back instead
    def __init__(s, c, w, u, d, bone, k=0.02, sq=2.1, ahead=False):
        super().__init__(bone, k); s.c, s.w, s.u, s.dn, s.sq, s.ahead = [np.array(q, float) if i < 4 else q for i, q in enumerate((c, w, u, d, sq, ahead))]; r = max(s.w.max(), s.u.max(), s.dn.max()); s.box = (s.c.min(0) - r, s.c.max(0) + r)
        t = np.gradient(s.c, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); s.up = np.stack([0 * t[:, 0], t[:, 2], -t[:, 1]], 1) if not ahead else np.stack([0 * t[:, 0], 0 * t[:, 0], 0 * t[:, 0] + 1], 1); s.up = s.up - (s.up * t).sum(1, keepdims=True) * t; s.up /= np.linalg.norm(s.up, axis=1, keepdims=True)
        n = len(s.c); q = np.linspace(0, n - 1, (n - 1) * 8 + 1); s.tt = q; mix = lambda a: np.stack([np.interp(q, np.arange(n), a[:, e]) for e in range(a.shape[1])], 1) if a.ndim == 2 else np.interp(q, np.arange(n), a); K = np.hanning(33)[1:-1]; K /= K.sum(); sm = lambda a: np.stack([np.convolve(np.concatenate([2 * a[:1, e].repeat(15) - a[15:0:-1, e], a[:, e], 2 * a[-1:, e].repeat(15) - a[-2:-17:-1, e]]), K, 'valid') for e in range(a.shape[1])], 1) if a.ndim == 2 else sm(a[:, None])[:, 0]; g = lambda a: (np.maximum(sm(mix(a)), 0.003) if a.ndim == 1 else sm(mix(a))).astype(f32); s.D = [g(s.c), g(s.up), g(s.w), g(s.u), g(s.dn)]; T = np.gradient(s.D[0], axis=0); s.D.append((T / np.linalg.norm(T, axis=1, keepdims=True)).astype(f32))
    def both(s, P):      # how far away, and where along the tube (in rings)
        c, up, w, u, dn, T = s.D; flat = P[0, :, :, 1:] if P.ndim == 4 else P[..., 1:]; sh = flat.shape[:-1]; q = flat.reshape(-1, 2); near = np.full(len(q), 1e9, f32); I = np.zeros(len(q), int)
        for i in range(len(c)): e = ((q - c[i, 1:]) ** 2).sum(1); m = e < near; near[m] = e[m]; I[m] = i
        a = np.clip(I - 1, 0, len(c) - 1); b = np.clip(I + 1, 0, len(c) - 1); A = c[a, 1:]; E = c[b, 1:] - A; t = np.clip(((q - A) * E).sum(1) / np.maximum((E ** 2).sum(1), 1e-12), 0, 1); L = lambda z: z[a] + (z[b] - z[a]) * (t[:, None] if z.ndim == 2 else t); cc, uu, ww, lu, ld, tt = [L(z) for z in (c, up, w, u, dn, T)]; X = q - cc[:, 1:]
        v = (X * uu[:, 1:]).sum(1); al = (X * tt[:, 1:]).sum(1); end = ((I == 0) & (al < 0)) | ((I == len(c) - 1) & (al > 0)); al = np.where(end, np.abs(al), 0); R = np.where(v > 0, lu, ld); rs = lambda z: z.reshape(sh); v, al, R, ww, x0 = rs(np.abs(v)), rs(al), rs(R), rs(ww), rs(cc[:, 0]); at = rs(s.tt[a] + (s.tt[b] - s.tt[a]) * t).astype(f32)
        h = np.abs(P[..., 0] - x0); f = ((h / ww) ** s.sq + (v / R) ** s.sq) ** f32(1 / s.sq); r = np.sqrt(h * h + v * v); dd = np.where(f > 1e-3, r * (1 - 1 / np.maximum(f, 1e-3)), -np.minimum(ww, R)); d = np.where(al > 0, np.sqrt(np.maximum(dd, 0) ** 2 + al * al), dd); return d.astype(f32), np.broadcast_to(at, d.shape)
    def d(s, P): return s.both(P)[0].astype(f32)
E3 = lambda p: np.array(p, float)
def rx(a): return rot("x", a)

class Beast:
    def __init__(s, kind):
        s.kind = kind; S = s.S = ALL[kind]; s.hb = S["back"]; s.paws = bool(S.get("paws")); b = refine(S["body"], 3); h = refine(S["head"], 3); k = s.hb
        s.body = Loft(np.stack([b[:, 0] * 0, b[:, 1], b[:, 0]], 1), np.maximum(b[:, 2], 0.004), np.maximum(b[:, 3], 0.004), np.maximum(b[:, 4], 0.004), "body", 0.02 * k, 2.25 if kind in ("cow",) else 2.1); s.neckof = np.clip(b[:, 5], 0, 2)
        s.head = Loft(np.stack([h[:, 0] * 0, h[:, 1], h[:, 0]], 1), np.maximum(h[:, 2], 0.004), np.maximum(h[:, 3], 0.004), np.maximum(h[:, 4], 0.004), "head", 0.035 * k, 2.2); s.legs = []
        for j, n in enumerate(("front", "hind")):
            G = S[n]; r0 = G["r"]; r = refine([[r0[0][0] + r0[0][3] * 0.6, r0[0][1], r0[0][2] * 0.15, r0[0][3] * 0.15], [r0[0][0] + r0[0][3] * 0.42, r0[0][1], r0[0][2] * 0.65, r0[0][3] * 0.65]] + r0, 3); up, low, hf = G["up"], G["low"], G["hoof"]; x = G["x"] * (1 - 0.14 * np.clip((up[0] - r[:, 0]) / up[0], 0, 1)); s.legs.append(Loft(np.stack([x, r[:, 0], r[:, 1]], 1), r[:, 2], r[:, 3], r[:, 3], n, 0.03 * k, 2.0, True))
    def hp(s, t, side, up):      # a spot on the head: t = which ring (0 is the back), side and up = -1 to 1 of its size
        R = s.S["head"]; i = min(int(t), len(R) - 2); f = t - i; z, y, w, u, d = [R[i][q] * (1 - f) + R[i + 1][q] * f for q in range(5)]; T = E3([0, R[i + 1][1] - R[i][1], R[i + 1][0] - R[i][0]]); T /= np.linalg.norm(T); U = E3([0, T[2], -T[1]]); return E3([0, y, z]) + E3([side * w, 0, 0]) + U * up * (u if up > 0 else d), T, U
    def turn(s, T): return np.stack([E3([1, 0, 0]), E3([0, T[2], -T[1]]), T], 1)      # so that z points along the head
    # ---------- muscles and bones, for anything with hooves ----------
    def hoofed(s, m=1.0, bony=0.0):
        k, S = s.hb, s.S; F, H = S["front"], S["hind"]; A = []; E = lambda c, r, kk=0.03, op="add", a=0: A.append(Egg(c, np.array(r) * k, "m", kk * k, op, rx(a) if a else None)); C = lambda a, b, r1, r2, kk=0.02, op="add": A.append(Cone(a, b, r1 * k, r2 * k, "m", kk * k, op))
        fx, fu, fl, fh = F["x"], F["up"], F["low"], F["hoof"]; hx, hu, hl, hh = H["x"], H["up"], H["low"], H["hoof"]
        def M(y, z, r, amp, kk=0.04, a=0, op="add"):      # a muscle right under the skin. amp: how far it bulges out
            i = int(np.argmin((s.body.c[:, 2] - z) ** 2 + 0.2 * (s.body.c[:, 1] - y) ** 2)); v = y - s.body.c[i, 1]; w = s.body.w[i] * math.sqrt(max(0.05, 1 - (v / (s.body.u[i] if v > 0 else s.body.dn[i])) ** 2)); x = w + (amp - r[0]) * k if op == "add" else w + (r[0] - amp) * k; E((max(x, 0), y, z), r, kk, op, a)
        M(fu[0] + 0.125 * k, fu[1] - 0.035 * k, (0.06, 0.125, 0.07), 0.012 * m, 0.05, -0.4)                                            # shoulder blade
        M(fu[0] + 0.02 * k, fu[1] + 0.02 * k, (0.06, 0.075, 0.07), 0.016 * m, 0.035)                                                   # point of the shoulder
        M(fu[0] + 0.01 * k, fu[1] - 0.085 * k, (0.05, 0.07, 0.05), 0.012 * m, 0.03)                                                    # back of the upper arm
        M(fu[0] + 0.08 * k, fu[1] - 0.16 * k, (0.03, 0.14, 0.022), 0.005, 0.045, -0.25, "cut")                                          # where the ribs start
        E((fx * 0.5, fu[0] - 0.005 * k, fu[1] + 0.1 * k), (0.055 * m, 0.065, 0.05), 0.03)                                              # chest
        C((fx * 1.03, fu[0] - 0.05 * k, fu[1] + 0.014 * k), (fx * 0.95, fl[0] + 0.08 * k, fl[1] + 0.006 * k), 0.046 * m, 0.02, 0.025)   # forearm
        E((fx * 0.95, fu[0] - 0.055 * k, fu[1] - 0.085 * k), (0.022, 0.03, 0.022), 0.025)                                              # elbow
        M(hu[0] + 0.05 * k, hu[1] + 0.02 * k, (0.08, 0.13, 0.115), 0.022 * m, 0.05)                                                    # haunch
        M(hu[0] + 0.0 * k, hu[1] - 0.095 * k, (0.06, 0.13, 0.05), 0.016 * m, 0.045, 0.15)                                                # back of the thigh
        M(hu[0] + 0.03 * k, hu[1] + 0.18 * k, (0.06, 0.1, 0.07), 0.012, 0.08, 0.1, "cut")                                            # the soft dip in front of the thigh
        E((hx * 1.04, hu[0] - 0.125 * k, hu[1] + 0.06 * k), (0.04, 0.06, 0.046), 0.065)                                              # stifle (its knee)
        C((hx * 1.0, hu[0] - 0.13 * k, hu[1] + 0.012 * k), (hx * 0.9, hl[0] + 0.07 * k, hl[1] + 0.014 * k), 0.056 * m, 0.02, 0.03)      # gaskin
        C((hx * 0.88, hl[0] + 0.12 * k, hl[1] + 0.012 * k), (hx * 0.88, hl[0] + 0.022 * k, hl[1] - 0.03 * k), 0.012, 0.0125, 0.012)     # the strong cord down to the hock
        E((hx * 0.88, hl[0] + 0.018 * k, hl[1] - 0.026 * k), (0.016, 0.02, 0.018), 0.012)                                              # point of the hock
        for x, lo, hf, s1 in ((fx * 0.9, fl, fh, 0), (hx * 0.87, hl, hh, 1)):
            if not s1: E((x, lo[0], lo[1] + 0.004 * k), (0.031, 0.03, 0.03), 0.02)                                                     # knee
            C((x, lo[0] - 0.045 * k, lo[1] - 0.019 * k), (x, hf[0] + 0.03 * k, hf[1] - 0.019 * k), 0.0105, 0.0105, 0.008)                # tendon down the back
            E((x, hf[0] + 0.004 * k, hf[1] - 0.006 * k), (0.026, 0.024, 0.029), 0.014)                                                 # fetlock
        if bony: M(hu[0] + 0.175 * k, hu[1] + 0.13 * k, (0.045, 0.03, 0.045), 0.014 * bony, 0.05); M(hu[0] + 0.15 * k, hu[1] + 0.2 * k, (0.04, 0.05, 0.05), 0.012 * bony, 0.05, 0, 'cut')
        return A
    def hooves(s, split):      # built on their own, so their edges stay crisp
        k, A = s.hb, []
        for G, x in ((s.S["front"], 0.9), (s.S["hind"], 0.87)):
            x *= G["x"]; r = G["r"][-1]; top = G["r"][-2]; z0, w0, l0 = r[1], r[2], r[3]; z1 = top[1]; h = top[0] * 1.05
            def f(P, x=x, z0=z0, w0=w0, l0=l0, z1=z1, h=h, tw=top[2], tl=top[3]):
                t = np.clip(P[..., 1] / h, 0, 1); w = w0 * 1.04 + (tw * 0.92 - w0 * 1.04) * t; l = l0 * 1.08 + (tl * 0.92 - l0 * 1.08) * t; z = z0 + (z1 - z0) * t; X, Z = P[..., 0] - x, P[..., 2] - z; Z = np.where(Z < 0, Z * 1.22, Z); q = np.sqrt((X / w) ** 2 + (Z / l) ** 2); d = (q - 1) * w * 0.9
                if split: d = np.maximum(d, (0.0045 * k * (1 - 0.5 * t) + 0.012 * k * ss(0.1, 1.0, Z / l) - np.abs(X)) * ss(-0.7, -0.1, Z / l))
                return np.maximum(np.maximum(d, P[..., 1] - h), -P[..., 1] - 0.0005)
            A.append(Fn(f, ((x - w0 * 1.3, -0.01, z0 - l0 * 1.5), (x + w0 * 1.3, h + 0.01, z0 + l0 * 1.5)), "hoof", 0.006 * k))
        return A
    # ---------- faces ----------
    def eyes(s, rim=1.0):
        ex, ey, ez, er = s.S["eye"]; c = E3((ex * 0.97, ey, ez)); _, T, U = s.hp(1.6, 0, 0); r = er; M = s.turn(T); return [Egg(c + U * r * 1.25 - [r * 0.3, 0, 0], (r * 1.3, r * 0.8, r * 2.2), "head", r * 1.3, turn=M), Egg(c, (r * 1.46, r * 1.5, r * 1.75), "head", r * 0.9, turn=M), Egg(c + T * r * 2.0 - U * r * 0.5 + [r * 0.9, 0, 0], (r * 0.5, r * 0.5, r * 0.9), "head", r, "cut", turn=M), Egg(c + [r * 1.5, 0, 0], (r * 1.05, r * 0.84 * rim, r * 1.3 * rim), "head", r * 0.3, "cut", turn=M)]
    def face_horse(s):
        k = s.hb; H = []; P = lambda t, a, b: s.hp(t, a, b)
        def e(t, a, b, r, kk, op="add", tilt=0): p, T, U = P(t, a, b); H.append(Egg(p, np.array(r) * k, "head", kk * k, op, s.turn(T) @ rx(tilt)))
        e(1.85, 0.62, -0.5, (0.024, 0.066, 0.072), 0.025)                 # the big round cheek
        e(3.1, 0.5, 0.35, (0.012, 0.012, 0.085), 0.018)                   # cheekbone ridge
        e(3.75, 1.12, -0.15, (0.016, 0.026, 0.06), 0.03, "cut")            # hollow below it
        e(3.4, 0, 0.9, (0.022, 0.012, 0.13), 0.02)                        # flat nose bone
        e(1.1, 0.5, 0.95, (0.02, 0.014, 0.022), 0.014, "cut")             # the little hollow above the eye
        e(5.45, 0.55, 0.22, (0.022, 0.026, 0.03), 0.014)                  # nostril, puffed out
        e(5.75, 0.98, 0.32, (0.0125, 0.0105, 0.019), 0.005, "cut", 0.55)
        e(6.1, 0, -0.55, (0.024, 0.017, 0.022), 0.012)                    # chin
        e(6.2, 0, 0.25, (0.026, 0.02, 0.014), 0.014)                      # upper lip
        s.mouth(H, 4.9, 6.9, -0.28, 0.0032); return H
    def mouth(s, H, t0, t1, up, r, dip=0.0):
        q = [s.hp(t, a, up - dip * i)[0] for i, (t, a) in enumerate(zip(np.linspace(t0, t1, 6), (0.93, 0.97, 0.97, 0.93, 0.8, 0.3)))]
        for a, b in zip(q, q[1:]): H.append(Cone(a, b, r * s.hb, r * s.hb, "head", 0.004 * s.hb, "groove"))
    def face_cow(s):
        k = s.hb; H = []
        def e(t, a, b, r, kk, op="add", tilt=0): p, T, U = s.hp(t, a, b); H.append(Egg(p, np.array(r) * k, "head", kk * k, op, s.turn(T) @ rx(tilt)))
        e(0.9, 0, 0.85, (0.05, 0.022, 0.03), 0.03)                        # poll: the bump between the horns
        e(1.9, 0.62, -0.5, (0.022, 0.05, 0.065), 0.025)                   # jaw
        e(2.9, 0.62, 0.1, (0.018, 0.018, 0.07), 0.022)                    # cheekbone
        e(3.5, 1.12, -0.2, (0.018, 0.028, 0.055), 0.03, "cut")
        e(3.0, 0, 0.85, (0.035, 0.012, 0.1), 0.025)                       # wide nose bone
        e(5.2, 0, 0.1, (0.064, 0.046, 0.036), 0.025)                      # big soft muzzle
        e(5.5, 0.55, 0.3, (0.024, 0.022, 0.024), 0.014)                  # nostrils
        e(6.05, 0.86, 0.5, (0.013, 0.0095, 0.02), 0.006, "cut", 0.35)
        e(5.2, 0, -0.8, (0.038, 0.02, 0.035), 0.016)                      # chin
        s.mouth(H, 4.3, 6.7, -0.36, 0.0036); return H
    def face_goat(s):
        k = s.hb; H = []
        def e(t, a, b, r, kk, op="add", tilt=0): p, T, U = s.hp(t, a, b); H.append(Egg(p, np.array(r) * k, "head", kk * k, op, s.turn(T) @ rx(tilt)))
        e(0.9, 0, 0.8, (0.045, 0.022, 0.035), 0.03); e(1.9, 0.6, -0.5, (0.018, 0.045, 0.055), 0.025); e(2.8, 0.55, 0.15, (0.014, 0.016, 0.065), 0.02); e(3.3, 1.0, -0.15, (0.014, 0.024, 0.04), 0.018, "cut"); e(3.0, 0, 0.85, (0.026, 0.013, 0.095), 0.022)
        e(5.0, 0.45, 0.3, (0.02, 0.021, 0.024), 0.014); e(5.35, 0.95, 0.45, (0.0085, 0.007, 0.016), 0.005, "cut", 0.5); e(5.0, 0, -0.75, (0.024, 0.018, 0.028), 0.014); s.mouth(H, 4.0, 6.0, -0.34, 0.0042)
        return H
    def paw(s, m=1.0):
        k, S = s.hb, s.S; A = []
        for G, x in ((S["front"], 0.87), (S["hind"], 0.87)):
            x *= G["x"]; r = G["r"][-1]; w, l = r[2], r[3]; z = r[1] + l * 0.55
            for q in (-0.66, -0.22, 0.22, 0.66): A.append(Egg((x + q * w * 0.95, w * 0.42, z + l * 0.16 * (1 - abs(q) * 1.2)), (w * 0.3, w * 0.44, l * 0.5), "m", w * 0.12))
        F, H = S["front"], S["hind"]; i = int(np.argmin(np.abs(s.body.c[:, 2] - F["up"][1]))); bw = s.body.w[i]; A.append(Egg((bw * 0.72, F["up"][0] + 0.1 * k, F["up"][1] - 0.02 * k), (0.06 * k, 0.16 * k, 0.09 * k), "m", 0.07 * k)); i = int(np.argmin(np.abs(s.body.c[:, 2] - H["up"][1]))); A.append(Egg((s.body.w[i] * 0.7, H["up"][0] + 0.02 * k, H["up"][1] + 0.01 * k), (0.085 * k * m, 0.17 * k, 0.15 * k), "m", 0.07 * k)); return A
    def face_pet(s):
        k = s.S["head"][2][2] / 0.07; H = []; kind = s.kind
        def e(t, a, b, r, kk, op="add", tilt=0): p, T, U = s.hp(t, a, b); H.append(Egg(p, np.array(r) * k, "head", kk * k, op, s.turn(T) @ rx(tilt)))
        if kind == "dog": e(2.35, 0.5, 0.75, (0.02, 0.011, 0.016), 0.014); e(1.7, 0.8, -0.35, (0.016, 0.03, 0.036), 0.02); e(2.5, 0, 0.95, (0.006, 0.006, 0.03), 0.014, "cut"); e(4.2, 0.62, -0.35, (0.013, 0.019, 0.032), 0.014); e(5.35, 0, 0.55, (0.0155, 0.0125, 0.0125), 0.006); e(5.75, 0.35, 0.5, (0.0045, 0.0042, 0.006), 0.002, "cut"); e(4.6, 0, -0.85, (0.016, 0.01, 0.03), 0.01); s.mouth(H, 3.4, 5.5, -0.35, 0.0026 * 0.14 / 0.53 * k * 3.4)
        if kind == "cat": e(3.5, 0.45, -0.1, (0.021, 0.0165, 0.018), 0.01); e(2.2, 0.75, -0.4, (0.02, 0.026, 0.03), 0.02); e(4.6, 0, -0.9, (0.013, 0.01, 0.011), 0.008); e(4.7, 0, 0.6, (0.0085, 0.006, 0.006), 0.004); e(3.3, 0, 0.75, (0.011, 0.01, 0.022), 0.012)
        if kind == "bunny": e(2.3, 0.7, -0.4, (0.018, 0.024, 0.028), 0.02); e(3.8, 0.4, -0.15, (0.018, 0.018, 0.016), 0.01); e(4.7, 0, 0.3, (0.007, 0.005, 0.005), 0.004); e(4.3, 0, -0.9, (0.012, 0.009, 0.01), 0.008)
        return H
    def neck(s, r=0.03, crest=0.0):
        k = s.hb; c = s.body.c; n = s.neckof; A = []; pick = lambda v: int(np.argmin(np.abs(n - v)))
        a, b = pick(0.25), pick(1.85); ba, bb = s.body, s.body; A.append(Cone(c[a] + [0, 0, 0] - ba.up[a] * ba.dn[a] * 0.88, c[b] - bb.up[b] * bb.dn[b] * 0.8, r * k, r * 0.7 * k, "body", 0.03 * k))      # windpipe
        q = [c[i] + [s.body.w[i] * 0.98, 0, 0] - s.body.up[i] * s.body.dn[i] * 0.5 for i in (pick(0.5), pick(1.1), pick(1.7))]
        if crest: A += [Cone(c[i] + s.body.up[i] * s.body.u[i] * 0.8, c[j] + s.body.up[j] * s.body.u[j] * 0.8, crest * k, crest * k, "body", 0.03 * k) for i, j in zip((pick(0.4), pick(1.0)), (pick(1.0), pick(1.8)))]
        return A
def noise(P, f, seed=0):      # soft lumpy noise, -1 to 1
    X = P * f + seed * 7.7; C = np.floor(X); u = X - C; u = u * u * (3 - 2 * u); C = C.astype(np.int64); r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): h = ((C[..., 0] + a) * 73856093) ^ ((C[..., 1] + b) * 19349663) ^ ((C[..., 2] + c) * 83492791); r = r + (np.sin((h % 99991) * 12.9898) * 43758.5453 % 1) * (u[..., 0] if a else 1 - u[..., 0]) * (u[..., 1] if b else 1 - u[..., 1]) * (u[..., 2] if c else 1 - u[..., 2])
    return (r * 2 - 1).astype(f32)
def near(b, shapes, h):      # the mix so far, for finding the surface
    return grid(b, shapes, h)
def locks(b, g, n, where, length, r, seed, bone="hair", flow=(0, -1, -0.35), lift=0.35):      # clumps of long hair that hang off the surface
    R = np.random.default_rng(seed); m = g.mesh("tmp"); P = co(m); N = nor(m); N = N * np.sign((N * (P - P.mean(0))).sum(1).mean()); w = where(P, N) * (P[:, 0] > -0.002); bpy.data.objects.remove(m); ok = np.where(w > 0.02)[0]; out = []; F = E3(flow) / np.linalg.norm(flow); pick = []
    for i in R.permutation(ok):
        if R.random() > w[i]: continue
        if all(((P[i] - P[j]) ** 2).sum() > (r * 1.25) ** 2 for j in pick[-600:]): pick.append(i)
        if len(pick) >= n: break
    for i in pick:
        q, u = P[i], N[i]; L = length(q) * R.uniform(0.75, 1.25); rr = r * R.uniform(0.8, 1.25); f = F - u * (F @ u); f = f / max(np.linalg.norm(f), 0.2); f = f + R.normal(0, 0.16, 3); a = q - u * rr * 0.55; c = q + u * rr * lift + f * L * 0.45; e = q + u * rr * lift * 0.6 + f * L * 0.8 + F * L * 0.2
        for z in (a, c, e): z[0] = max(z[0], 0)
        out += [Cone(a, c, rr, rr * 0.95, bone, rr * 0.55), Cone(c, e, rr * 0.95, rr * 0.18, bone, rr * 0.4)]
    return out
def sculpt(kind):
    shaggy = kind == "cowshag"; shorn = kind == "sheepshorn"; kind = "cow" if shaggy else "sheep" if shorn else kind; b = Beast(kind); b.shaggy = shaggy; b.shorn = shorn; k = b.hb; soft = []; face = []; hoof = []
    if kind == "horse": soft = b.hoofed(1.08) + b.neck(0.026, 0.014); face = b.face_horse() + b.eyes(); hoof = b.hooves(False)
    if kind == "cow": soft = b.hoofed(0.95, 1.0) + b.neck(0.03); face = b.face_cow() + b.eyes(); hoof = b.hooves(True)
    if kind == "goat": soft = b.hoofed(0.85, 0.7) + b.neck(0.03); face = b.face_goat() + b.eyes(); hoof = b.hooves(True)
    if kind == "sheep": soft = b.hoofed(0.7); face = b.face_goat() + b.eyes(); hoof = b.hooves(True)
    if kind == "bison": soft = b.hoofed(0.9) ; face = b.face_cow() + b.eyes(); hoof = b.hooves(True)
    if b.paws: soft = b.paw(1.25 if kind == "bunny" else 1.0); face = b.face_pet() + b.eyes(1.12)
    return b, [b.body] + b.legs + soft + [b.head] + face + hoof
def half(g, v):      # only the right side (the left is a mirror)
    c = g.n[0] // 2; q = Grid((0, 0, 0), (g.h, g.h, g.h), g.h); q.lo = np.array([0, g.lo[1], g.lo[2]]); q.v = v[c:].copy(); q.n = np.array(q.v.shape); q.ax = [(q.lo[i] + g.h * np.arange(q.n[i])).astype(f32) for i in range(3)]; q.full = g.copy(); q.full.v = v; return q
def whole(q): return np.concatenate([q.v[:0:-1], q.v], 0)
def coatup(b, g):      # wool and shaggy hair
    k = b.hb
    if b.kind == "sheep" and not b.shorn:
        P = g.spots((slice(None),) * 3); S = b.S; A = P.copy(); A[..., 0] = np.abs(A[..., 0]); hd = b.head.d(A); y = P[..., 1]; rest = b.body.d(A); leg = np.minimum(*[l.d(A) for l in b.legs])
        woolly = np.minimum(rest, leg + 0.1 * ss(0.36, 0.26, y)); cap = b.hp(0.75, 0, 1.0)[0]; d = np.sqrt((((P - cap) / (1.15, 0.8, 1.0)) ** 2).sum(-1)) - 0.03; fleece = woolly - 0.026; fleece = smax(fleece, -(hd - 0.008 - 0.03 * ss(0.0, 0.05, y - 0.86)), 0.02); fleece = smin(fleece, d.astype(f32), 0.02)
        W = half(g, fleece.astype(f32)); m = W.full.mesh("tmp"); Q, N = co(m), nor(m); N *= np.sign((N * (Q - Q.mean(0))).sum(1).mean()); bpy.data.objects.remove(m); R = np.random.default_rng(3); pick = np.zeros((0, 3)); balls = []
        for i in R.permutation(np.where(Q[:, 0] > -0.002)[0]):
            r = R.uniform(0.013, 0.021)
            if len(pick) and ((pick - Q[i]) ** 2).sum(1).min() < 0.0235 ** 2: continue
            pick = np.vstack([pick, Q[i]]); balls.append(Egg(Q[i] + N[i] * R.uniform(-0.002, 0.006), (r, r * R.uniform(0.8, 1.1), r * R.uniform(0.9, 1.2)), "wool", 0.007))
        W.mix(balls); fleece = whole(W); say(len(balls), "tufts"); g.skin = g.v.copy(); g.v = smin(g.v, fleece, 0.004); g.fleece = fleece
    if b.kind == "bison":
        top = lambda P: ss(-0.15, 0.35, P[:, 2]); F = b.S["front"]; H = b.S["head"]
        def where(P, N): a = np.abs(P[:, 0]); hd = b.head.both(P)[0] < 0.03; muzzle = P[:, 2] + (1.0 - P[:, 1]) * 0.9 > 1.33; eye = ((P - (b.S["eye"][0], b.S["eye"][1], b.S["eye"][2])) ** 2).sum(1) < 0.055 ** 2; return np.where(muzzle | eye, 0, np.where(hd, 1, top(P))) * (P[:, 1] > 0.5)
        def length(q): hd = float(b.head.both(q[None].astype(f32))[0][0]) < 0.03; return 0.15 if hd else 0.1 + 0.1 * float(ss(0.95, 0.6, q[1])) + 0.03
        L = locks(b, g, 520, where, length, 0.021, 5); R = np.random.default_rng(9)
        for i in range(26): z = R.uniform(1.0, 1.2); x = R.uniform(0, 0.07); y = 0.86 - (z - 1.0) * 0.95; L += [Cone((x, y, z - 0.05), (x * 1.1, y - 0.16, z - 0.075), 0.03, 0.026, "hair", 0.02), Cone((x * 1.1, y - 0.16, z - 0.075), (x * 0.5, y - 0.32 - R.uniform(0, 0.06), z - 0.11), 0.026, 0.005, "hair", 0.014)]      # the beard
        keep = g.v.copy(); q = half(g, g.v); q.mix(L); g.v = whole(q); g.skin = keep; g.fleece = g.v - keep
    if b.kind == "cow" and b.shaggy:
        def where(P, N): t = b.head.both(P); hd = t[0] < 0.02; return np.where(hd & (t[1] > 4.5), 0, np.where(hd & (((P - b.S["eye"][:3]) ** 2).sum(1) < 0.05 ** 2), 0, 1)) * (P[:, 1] > 0.34)
        L = locks(b, g, 900, where, lambda q: 0.09 + 0.1 * float(ss(0.95, 0.65, q[1])), 0.02, 8); keep = g.v.copy(); q = half(g, g.v); q.mix(L); g.v = whole(q); g.skin = keep; g.fleece = g.v - keep
    return g
def grid(b, shapes, h):
    S = b.S; z0 = S["body"][0][0] - 0.12 * b.hb; z1 = max(q[0] for q in S["head"]) + 0.06 * b.hb; top = max(max(q[1] + q[3] for q in S["body"]), max(q[1] + q[3] for q in S["head"])) + 0.14 * b.hb; w = max(q[2] for q in S["body"]) * 1.35 + 0.05 * b.hb
    g = Grid((0, -0.02 * b.hb, z0), (w, top, z1), h); g.mix(shapes); g.v = np.concatenate([g.v[:0:-1], g.v], 0); g.n = np.array(g.v.shape); g.lo = np.array([-(g.n[0] // 2) * h, g.lo[1], g.lo[2]]); g.ax = [(g.lo[i] + h * np.arange(g.n[i])).astype(f32) for i in range(3)]; return g
TRIS = dict(horse=6800, cow=6800, goat=5600, sheep=9500, bison=12000, cowshag=13000, sheepshorn=5600, dog=5200, cat=5000, bunny=4600)
def save(name, b, g, o):      # the light copy: where every corner is, what kind of skin it is, and which bones move it
    k, S = b.hb, b.S; P = co(o); N0 = g.slope(P, 0.004 * k); bend = soften(o, np.linalg.norm(N0 - soften(o, N0, 4), axis=1)[:, None], 2)[:, 0]; A = np.abs(P * [1, 0, 0]) + P * [0, 1, 1]; hd = b.head.d(A.astype(f32)); eye = np.exp(-((A - np.array(S["eye"][:3])) ** 2).sum(1) / (S["eye"][3] * 2.2) ** 2); hairy = hasattr(g, "fleece")
    keep = np.clip(0.05 + 0.3 * (hd < 0.03 * k) + 0.6 * eye + (0.6 if hairy else 1.8) * bend + 0.15 * (P[:, 1] < 0.06 * k), 0, 1); lo = lighter(o, TRIS[name], keep); p = co(lo); ix = tris(lo); n = g.slope(p, 0.005 * k); A = (np.abs(p * [1, 0, 0]) + p * [0, 1, 1]).astype(f32); ao = soften(lo, shade(p, n, tree([lo]), 40, 0.16 * k)[:, None], 2, 0.5)[:, 0]
    dh, th = b.head.both(A); db, tb = b.body.both(A); L = [l.d(A) for l in b.legs]; th = th / (len(b.head.c) - 1); y = p[:, 1]
    if name == "bison": dh = np.where((A[:, 2] > 0.95) & (y < 0.9), dh - 0.2, dh)
    sg = 0.018 * k; db2 = db + 0.35 * k * ss(0.62 * S["front"]["up"][0], 0.35 * S["front"]["up"][0], y); E = np.stack([db2, dh - 0.008 * k, L[0], L[1]], 1); E = E - E.min(1, keepdims=True); w = np.exp(-np.minimum(E / sg, 60)); w /= w.sum(1, keepdims=True); w = soften(lo, w, 3, 0.5); W = np.zeros((len(p), 20)); nb = np.interp(tb, np.arange(len(b.neckof)), b.neckof)
    W[:, 0] += w[:, 0] * np.clip(1 - nb, 0, 1); W[:, 1] += w[:, 0] * np.clip(1 - np.abs(nb - 1), 0, 1); W[:, 2] += w[:, 0] * np.clip(nb - 1, 0, 1); W[:, 3] += w[:, 1]
    for j, n_ in enumerate(("front", "hind")):
        G = S[n_]; up, kn, hf = G["up"][0], G["low"][0], G["hoof"][0]; bl = (up - kn) * 0.14; lw = w[:, 2 + j]; a = ss(up + bl * 1.5, up - bl, y); c = ss(kn + bl, kn - bl, y); d = ss(hf + bl * 0.5, hf - bl * 0.4, y)
        for side in (0, 1): B = 8 + j * 6 + side * 3; on = (p[:, 0] >= 0) if side == 0 else (p[:, 0] < 0); q = lw * on; W[:, 0] += q * (1 - a); W[:, B] += q * a * (1 - c); W[:, B + 1] += q * a * c * (1 - d); W[:, B + 2] += q * a * c * d
    leg = w[:, 2:].sum(1); low = np.where(L[0] < L[1], ss(S["front"]["up"][0] * 0.72, S["front"]["low"][0] * 0.95, y), ss(S["hind"]["up"][0] * 0.72, S["hind"]["low"][0] * 0.95, y)) * ss(0.2, 0.7, leg); top = S["front"]["r"][-2][0] * 1.05; tag = np.zeros((len(p), 4)); tag[:, 0] = low + (0 if b.paws else ss(top * 1.55, top * 0.45, y)); edge = 0.96 if S.get("tinyNose") else 0.93 if b.paws else 0.87; nose = ss(edge - 0.04, edge + 0.03, th); tag[:, 1] = ss(0.25, 0.6, w[:, 1]) * (0.5 + 0.5 * th + nose)
    if hairy: f = g.copy(); f.v = (g.skin - g.v).astype(f32); tag[:, 2] = ss(0.001 * k, 0.005 * k, f.at(p)) ; tag[:, 2] = ss(0.2, 0.6, soften(lo, tag[:, 2:3], 8, 0.5)[:, 0]) * (0.5 if name == "sheep" else 0.35 if name == "cowshag" else 1)
    bi = np.argsort(-W, 1)[:, :4]; bw = np.take_along_axis(W, bi, 1); bw /= bw.sum(1, keepdims=True); fn = np.cross(p[ix[:, 1]] - p[ix[:, 0]], p[ix[:, 2]] - p[ix[:, 0]])
    if (fn * n[ix].mean(1)).sum(1).mean() < 0: ix = ix[:, ::-1]
    headness = w[:, 1]; np.savez(f"out/{name}.npz", p=p, n=n, ao=ao, tag=tag, bi=bi, bw=bw, ix=ix, hd=headness, nb=nb); say(name, len(p), "corners", len(ix), "triangles")
if __name__ == "__main__":
    A = sys.argv[sys.argv.index("--") + 1:]; bpy.ops.wm.read_factory_settings(use_empty=True); O = []; C = []
    for kind in A[0].split(","):
        b, S = sculpt(kind); say(kind, len(S), "shapes"); g = coatup(b, grid(b, S, 0.0052 * b.hb)); say("melted", g.n); o = g.mesh(kind); put(o, soften(o, co(o), 2, 0.5)); save(kind, b, g, o); O, C = [o], [(0.3, 0.13, 0.05)]; ex, ey, ez, er = b.S["eye"]
        for q in (1, -1): bpy.ops.mesh.primitive_uv_sphere_add(radius=er * 1.2, location=(q * ex * 0.97, ey, ez), segments=24, ring_count=12); O.append(bpy.context.object); C.append((0.01, 0.008, 0.006))
        if len(A) > 1: continue
        k = b.hb; hz, hy = b.S["head"][3][0], b.S["head"][3][1]; studio(O, C, "out", [(kind + "1", (3.0 * k, 0.95 * k, 1.2 * k), (0, 0.56 * k, 0.08 * k), 0.56), (kind + "2", (hz * 0 + 0.75 * k, hy + 0.12 * k, hz + 0.75 * k), (0, hy, hz), 0.55)], (900, 760), 16); say("pictures")
