"""tube.py : tubes that follow a line of rings, and lumpy noise. (Shared by the animals and the birds.)"""
from clay import *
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

def noise(P, f, seed=0):      # soft lumpy noise, -1 to 1
    X = P * f + seed * 7.7; C = np.floor(X); u = X - C; u = u * u * (3 - 2 * u); C = C.astype(np.int64); r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): h = ((C[..., 0] + a) * 73856093) ^ ((C[..., 1] + b) * 19349663) ^ ((C[..., 2] + c) * 83492791); r = r + (np.sin((h % 99991) * 12.9898) * 43758.5453 % 1) * (u[..., 0] if a else 1 - u[..., 0]) * (u[..., 1] if b else 1 - u[..., 1]) * (u[..., 2] if c else 1 - u[..., 2])
    return (r * 2 - 1).astype(f32)
