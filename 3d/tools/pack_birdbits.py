"""pack_birdbits.py : squeeze the sculpted bird parts into tex/birdbits.bin.     python tools/pack_birdbits.py FILE.npz"""
import sys, json, numpy as np
z = np.load(sys.argv[1]); L, out = {}, b""
for k in sorted({q.split(".")[0] for q in z.files}):
    E = {}
    def put(name, t, a):
        global out
        a = np.ascontiguousarray(np.round(a)).astype({"h": "<i2", "b": "i1", "B": "u1", "H": "<u2"}[t]); out += b"\0" * (-len(out) % 4); E[name] = [t, len(out), a.size]; out += a.tobytes()
    put("p", "h", z[k + ".p"] * 200); put("n", "b", z[k + ".n"] * 127); put("ao", "B", np.clip(z[k + ".ao"], 0, 1) * 255); put("t", "B", np.clip(z[k + ".t"], 0, 1) * 255); put("uv", "h", z[k + ".uv"] * 2000); put("ix", "H", z[k + ".ix"]); L[k] = E
open("tex/birdbits.bin", "wb").write(out); json.dump(L, open("tex/birdbits.json", "w"), separators=(",", ":")); print(len(out) // 1024, "KB")
