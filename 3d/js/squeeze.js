/*
  ================================================================
   squeeze.js — OPENS THE SQUEEZED PICTURES (the .ktx2 files)
  ================================================================
  A normal picture gets unpacked to full size in the iPad's memory. A
  squeezed one stays small in there, so there is room for lots more of
  them. Every kind of device likes its own kind of squeezing, and the
  helper in lib/libktx_read.js changes ours into the right one.

  tools/pack_textures.py makes the .ktx2 files out of the pictures.
  If anything goes wrong here, the game uses the normal pictures.
*/
import * as THREE from "../lib/three.module.js";

let lib = null, kind;
// Which kind of squeezing can this device read? [the library's name, three.js's name, the graphics chip's name]
const KINDS = [["ASTC_4x4_RGBA", THREE.RGBA_ASTC_4x4_Format, "WEBGL_compressed_texture_astc"], ["BC7_RGBA", THREE.RGBA_BPTC_Format, "EXT_texture_compression_bptc"], ["ETC2_RGBA", THREE.RGBA_ETC2_EAC_Format, "WEBGL_compressed_texture_etc"], ["BC3_RGBA", THREE.RGBA_S3TC_DXT5_Format, "WEBGL_compressed_texture_s3tc"]];
function pickKind() {
  const gl = document.createElement("canvas").getContext("webgl2"); if (!gl) return null;
  const k = KINDS.find((q) => gl.getExtension(q[2])) || null, lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext(); return k;
}
const ready = () => lib || (lib = (async () => {
  kind = pickKind(); if (!kind || new URLSearchParams(location.search).has("nosqueeze")) throw new Error("no squeezed pictures here");
  await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "lib/libktx_read.js"; s.onload = ok; s.onerror = no; document.head.append(s); });
  return window.createKtxReadModule({ locateFile: (f) => "lib/" + f });
})());

// Opens one file. Gives back every size of the picture, biggest first. skip: leave out this many of the biggest ones
async function open(name, skip) {
  const [K, file] = await Promise.all([ready(), fetch("tex/" + name + ".ktx2").then((r) => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); })]);
  const T = new K.texture(new Uint8Array(file)), out = [];
  try {
    const r = T.transcodeBasis(K.transcode_fmt[kind[0]], 0); if (r.value) throw new Error(name + " would not open");
    for (let m = skip, w = T.baseWidth >> skip, h = T.baseHeight >> skip; w > 0 || h > 0; m++, w >>= 1, h >>= 1) out.push({ data: new Uint8Array(T.getImage(m, 0, 0)), width: Math.max(w, 1), height: Math.max(h, 1) });
  } finally { T.delete(); }
  return out;
}
function finish(t, { srgb = true, repeat = true, aniso = 8 } = {}) {
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; return t;
}
export async function squeezed(name, o = {}) { const m = await open(name, o.skip || 0); return finish(new THREE.CompressedTexture(m, m[0].width, m[0].height, kind[1]), o); }
// A few pictures of the same size, stacked up like a deck of cards
export async function squeezedStack(names, o = {}) {
  const all = []; for (const n of names) all.push(await open(n, o.skip || 0));
  const mips = all[0].map((m, i) => { const data = new Uint8Array(m.data.length * all.length); all.forEach((a, j) => data.set(a[i].data, j * m.data.length)); return { data, width: m.width, height: m.height }; });
  return finish(new THREE.CompressedArrayTexture(mips, mips[0].width, mips[0].height, all.length, kind[1]), o);
}
