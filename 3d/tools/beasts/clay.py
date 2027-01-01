"""
  clay.py : SHAPES THAT MELT TOGETHER LIKE CLAY
  Every shape knows how far away any spot is from its surface. Mix those numbers softly and the shapes
  melt into each other. Then Blender turns the result into a mesh.
"""
import os, bpy, numpy as np, openvdb as vdb, sys, time, math
from mathutils.bvhtree import BVHTree
from mathutils import Vector
T0 = time.time(); say = lambda *a: print("[%5.1fs]" % (time.time() - T0), *a, flush=True)
f32 = np.float32; V = lambda *a: np.array(a, float)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * 0.25
def smax(a, b, k): return -smin(-a, -b, k)
def rot(axis, a): c, s = math.cos(a), math.sin(a); return np.array({"x": [[1, 0, 0], [0, c, -s], [0, s, c]], "y": [[c, 0, s], [0, 1, 0], [-s, 0, c]], "z": [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis])

class Shape:      # bone: which bone moves it. k: how softly it melts in. op: "add", "cut" or "groove"
    def __init__(s, bone, k, op="add"): s.bone, s.k, s.op = bone, k, op
class Cone(Shape):      # a stick that is r1 thick at one end and r2 at the other. flat: squash it in z
    def __init__(s, a, b, r1, r2, bone, k=0.02, op="add", squash=(1, 1, 1)): super().__init__(bone, k, op); s.a, s.b, s.r1, s.r2, s.q = np.array(a, float), np.array(b, float), r1, r2, np.array(squash, float); r = max(r1, r2) / s.q.min(); s.box = (np.minimum(s.a, s.b) - r, np.maximum(s.a, s.b) + r)
    def d(s, P): q = s.q.astype(f32); A = (s.a * s.q).astype(f32); B = (s.b * s.q).astype(f32); D = B - A; X = P * q - A; t = np.clip((X @ D) / max(float(D @ D), 1e-12), 0, 1); return (np.sqrt(((X - t[..., None] * D) ** 2).sum(-1)) - (s.r1 + (s.r2 - s.r1) * t)) / f32(s.q.max())
class Egg(Shape):       # a stretched ball. turn: a 3x3 rotation
    def __init__(s, c, r, bone, k=0.02, op="add", turn=None): super().__init__(bone, k, op); s.c, s.r, s.m = np.array(c, float), np.array(r if np.ndim(r) else [r] * 3, float), turn; q = s.r.max() if turn is not None else s.r; s.box = (s.c - q, s.c + q)
    def d(s, P):
        X = P - s.c.astype(f32)
        if s.m is not None: X = X @ s.m.astype(f32)
        r = s.r.astype(f32); a = np.sqrt(((X / r) ** 2).sum(-1)); b = np.sqrt(((X / (r * r)) ** 2).sum(-1)); return a * (a - 1) / np.maximum(b, 1e-6)
class Fn(Shape):        # any formula
    def __init__(s, f, box, bone, k=0.02, op="add"): super().__init__(bone, k, op); s.f, s.box = f, (np.array(box[0], float), np.array(box[1], float))
    def d(s, P): return s.f(P).astype(f32)
def place(shapes, M, o):      # move shapes: turn by M, then slide to o
    for s in shapes:
        if isinstance(s, Cone): s.__init__(M @ s.a + o, M @ s.b + o, s.r1, s.r2, s.bone, s.k, s.op, s.q)
        elif isinstance(s, Egg): s.__init__(M @ s.c + o, s.r, s.bone, s.k, s.op, M if s.m is None else M @ s.m)
    return shapes

class Grid:
    def __init__(g, lo, hi, step): g.lo = np.array(lo, float); g.h = step; g.n = np.ceil((np.array(hi) - g.lo) / step).astype(int) + 1; g.v = np.full(g.n, 0.06, f32); g.ax = [(g.lo[i] + step * np.arange(g.n[i])).astype(f32) for i in range(3)]
    def part(g, box, pad): a = np.clip(np.floor((box[0] - pad - g.lo) / g.h).astype(int), 0, g.n); b = np.clip(np.ceil((box[1] + pad - g.lo) / g.h).astype(int) + 1, 0, g.n); return tuple(slice(x, y) for x, y in zip(a, b))
    def spots(g, sl): return np.stack(np.meshgrid(*[g.ax[i][sl[i]] for i in range(3)], indexing="ij"), -1)
    def mix(g, shapes):
        for s in shapes:
            sl = g.part(s.box, 0.05 if s.op == "add" else s.k + 0.002)
            if any(q.stop <= q.start for q in sl): continue
            d = s.d(g.spots(sl)); v = g.v[sl]
            g.v[sl] = smin(v, d, s.k) if s.op == "add" else smax(v, -d, s.k)
        return g
    def copy(g): q = object.__new__(Grid); q.__dict__ = dict(g.__dict__); q.v = g.v.copy(); return q
    def at(g, P):      # read the number at any spot (blends the 8 nearest)
        X = np.clip((P - g.lo) / g.h, 0, g.n - 1.001); i = X.astype(int); u = X - i; r = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1): r = r + g.v[i[:, 0] + a, i[:, 1] + b, i[:, 2] + c] * np.abs(1 - a - u[:, 0]) * np.abs(1 - b - u[:, 1]) * np.abs(1 - c - u[:, 2])
        return r
    def slope(g, P, e=None): e = e or g.h; D = np.stack([g.at(P + np.eye(3)[i] * e) - g.at(P - np.eye(3)[i] * e) for i in range(3)], 1); return D / np.maximum(np.linalg.norm(D, axis=1, keepdims=True), 1e-9)
    def mesh(g, name):
        q = vdb.FloatGrid(0.06); q.copyFromArray(g.v); q.transform = vdb.createLinearTransform(voxelSize=g.h); p, quads = q.convertToQuads(0.0); p = p + g.lo
        o = make(name, p, quads[:, ::-1]); N = nor(o); return o
def make(name, p, f):
    m = bpy.data.meshes.new(name); m.from_pydata(p.tolist(), [], f.tolist()); m.validate(); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o
def only(o): bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o
def co(o): a = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get("co", a); return a.reshape(-1, 3)
def put(o, p): o.data.vertices.foreach_set("co", p.ravel()); o.data.update()
def nor(o): a = np.empty(len(o.data.vertices) * 3); o.data.vertex_normals.foreach_get("vector", a); return a.reshape(-1, 3)
def tris(o): o.data.calc_loop_triangles(); a = np.empty(len(o.data.loop_triangles) * 3, int); o.data.loop_triangles.foreach_get("vertices", a); return a.reshape(-1, 3)
def edges(o): a = np.empty(len(o.data.edges) * 2, int); o.data.edges.foreach_get("vertices", a); return a.reshape(-1, 2)
def soften(o, x, n, m=0.6):
    e = edges(o); c = len(o.data.vertices); deg = np.maximum(np.bincount(e.ravel(), minlength=c), 1)[:, None]
    for _ in range(n): x = x + m * (np.stack([np.bincount(e[:, 0], x[e[:, 1], k], c) + np.bincount(e[:, 1], x[e[:, 0], k], c) for k in range(x.shape[1])], 1) / deg - x)
    return x
def lighter(o, want, keep):      # fewer triangles. keep: 0-1 for each corner, how much detail to save there
    lo = o.copy(); lo.data = o.data.copy(); bpy.context.scene.collection.objects.link(lo); only(lo); g = lo.vertex_groups.new(name="keep"); q = np.round(np.clip(keep, 0, 1) * 20)
    for i in range(21): g.add(np.where(q == i)[0].tolist(), i / 20, "REPLACE")
    lo.modifiers.new("t", "TRIANGULATE"); bpy.ops.object.modifier_apply(modifier="t")
    for step in (8, 3, 1):
        if want * step >= len(lo.data.polygons): continue
        m = lo.modifiers.new("d", "DECIMATE"); m.ratio = want * step / len(lo.data.polygons); m.use_collapse_triangulate = True; m.vertex_group = "keep"; m.invert_vertex_group = True; m.vertex_group_factor = 3.0; bpy.ops.object.modifier_apply(modifier="d")
    return lo
def shade(P, N, blockers, rays=48, reach=0.12):      # how much sky can each spot see? Folds and armpits come out darker
    R = np.random.default_rng(4); u = R.random((rays, 2)); z = np.sqrt(1 - u[:, 0] * 0.96); r = np.sqrt(1 - z * z); D = np.stack([r * np.cos(u[:, 1] * 6.2832), r * np.sin(u[:, 1] * 6.2832), z], 1); out = np.zeros(len(P)); T = np.cross(N, np.where(np.abs(N[:, :1]) > 0.9, [[0, 1, 0]], [[1, 0, 0]])); T /= np.linalg.norm(T, axis=1, keepdims=True); B = np.cross(N, T)
    for i in range(len(P)):
        o = Vector(P[i] + N[i] * 0.003)
        for d in D: h = blockers.ray_cast(o, Vector(T[i] * d[0] + B[i] * d[1] + N[i] * d[2]), reach); out[i] += 1 if h[0] is None else (h[3] / reach) ** 0.5 * 0.7
    return out / rays
def tree(objs):
    p, f, n = [], [], 0
    for o in objs: a = co(o); p += a.tolist(); f += (tris(o) + n).tolist(); n += len(a)
    return BVHTree.FromPolygons(p, f)

# ---------- Taking a look ----------
def studio(objs, colors, out, views, size=(700, 900), samples=20):
    from mathutils import Matrix
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.samples = samples; sc.cycles.use_denoising = False; sc.render.resolution_x, sc.render.resolution_y = size; sc.view_settings.view_transform = "Standard"
    for o in bpy.data.objects: o.hide_render = o not in objs
    for o, c in zip(objs, colors):
        mt = bpy.data.materials.new("m"); mt.use_nodes = True; b = mt.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (*c, 1); b.inputs["Roughness"].default_value = 0.6; o.data.materials.clear(); o.data.materials.append(mt); only(o); bpy.ops.object.shade_smooth()
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); sun.data.energy = 3; sun.data.angle = 0.2; sun.rotation_euler = Vector((-0.6, -0.8, -0.9)).to_track_quat("-Z", "Y").to_euler(); sc.collection.objects.link(sun)
    wd = bpy.data.worlds.new("w"); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.62, 0.75, 1); wd.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
    for name, frm, at, fov in views:
        cam.data.angle = fov; z = -(Vector(at) - Vector(frm)).normalized(); x = Vector((0, 1, 0)).cross(z).normalized(); y = z.cross(x); m = Matrix((x, y, z)).transposed().to_4x4(); m.translation = Vector(frm); cam.matrix_world = m; sc.render.filepath = f"{os.path.abspath(out)}/{name}.png"; bpy.ops.render.render(write_still=True)
