"""pack_beasts.py : squeeze the sculpted animals into tex/beasts.bin.   python tools/pack_beasts.py FOLDER kind,kind,..."""
import sys, json, numpy as np
F, L, out = sys.argv[1], {}, b""
for k in sys.argv[2].split(","):
    z = np.load(f"{F}/{k}.npz"); E = {}
    def put(name, t, a):
        global out
        a = np.ascontiguousarray(np.round(a)).astype({"h": "<i2", "b": "i1", "B": "u1", "H": "<u2"}[t]); out += b"\0" * (-len(out) % 4); E[name] = [t, len(out), a.size]; out += a.tobytes()
    bw = np.round(z["bw"] * 255); bw[:, 0] += 255 - bw.sum(1)
    put("p", "h", z["p"] * 8000); put("n", "b", z["n"] * 127); put("tag", "B", np.clip(z["tag"] / 2, 0, 1) * 255); put("ao", "B", np.clip(z["ao"], 0, 1) * 255); put("hd", "B", np.clip(z["hd"] + np.clip(z["nb"], 0, 1) * 0.6, 0, 1) * 255); put("bi", "B", z["bi"]); put("bw", "B", bw); put("ix", "H", z["ix"]); L[k] = E
open("tex/beasts.bin", "wb").write(out); json.dump(L, open("tex/beasts.json", "w"), separators=(",", ":")); print(len(out) // 1024, "KB")
