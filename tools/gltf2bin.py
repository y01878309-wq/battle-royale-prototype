#!/usr/bin/env python3
"""glTF/GLB -> the game's models/<name>.bin (+ textures).  usage: gltf2bin.py <in.gltf|glb> <name> [--tris N] [--tex 512] [--skip regex] [--keep regex]
Bakes node transforms, merges every mesh by material, optionally decimates (vertex clustering) to ~N triangles, shrinks textures
(opaque -> .jpg, alpha cut-outs -> .png) and writes the header the Models loader reads (adds "at":1 for alpha-tested materials)."""
import sys, json, struct, re, os, argparse
import numpy as np
from PIL import Image
ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('name'); ap.add_argument('--tris', type=int, default=0); ap.add_argument('--tex', type=int, default=512)
ap.add_argument('--skip', default=''); ap.add_argument('--scale', type=float, default=1); ap.add_argument('--shift', default='0,0,0', help='x,y,z added after --scale'); ap.add_argument('--only', default='', help='keep only the subtree(s) of nodes whose name matches'); ap.add_argument('--out', default='models'); ap.add_argument('--rot', type=float, default=0, help='degrees about +Y, so the long axis ends up along z'); a = ap.parse_args()
def load(p):
    b = open(p, 'rb').read()
    if b[:4] == b'glTF':
        jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); off = 20 + jl; bin_ = None
        if off < len(b): bl = struct.unpack('<I', b[off:off + 4])[0]; bin_ = b[off + 8:off + 8 + bl]
        return j, bin_, None
    j = json.loads(b); d = os.path.dirname(p); bufs = [open(os.path.join(d, x['uri']), 'rb').read() for x in j['buffers']]
    return j, bufs[0], d
j, BIN, D = load(a.src)
def bview(i):
    v = j['bufferViews'][i]; o = v.get('byteOffset', 0); return BIN[o:o + v['byteLength']]
def acc(i):
    A = j['accessors'][i]; v = j['bufferViews'][A['bufferView']]; nc = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[A['type']]
    dt = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1', 5120: 'i1', 5122: '<i2'}[A['componentType']]; isz = np.dtype(dt).itemsize
    o = v.get('byteOffset', 0) + A.get('byteOffset', 0); st = v.get('byteStride', nc * isz)
    if st == nc * isz: r = np.frombuffer(BIN, dtype=dt, count=A['count'] * nc, offset=o).reshape(A['count'], nc)
    else: r = np.stack([np.frombuffer(BIN, dtype=dt, count=nc, offset=o + k * st) for k in range(A['count'])])
    if A.get('normalized'): r = r / np.iinfo(dt).max
    return r
def local(n):
    if 'matrix' in n: return np.array(n['matrix'], dtype=float).reshape(4, 4).T
    t = n.get('translation', [0, 0, 0]); q = n.get('rotation', [0, 0, 0, 1]); s = n.get('scale', [1, 1, 1]); x, y, z, w = q
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M = np.eye(4); M[:3, :3] = R * np.array(s); M[:3, 3] = t; return M
buckets = {}
def walk(i, P, on=False):
    n = j['nodes'][i]; M = P @ local(n); on = on or not a.only or bool(re.fullmatch(a.only, n.get('name', '') or ''))
    if a.skip and re.search(a.skip, n.get('name', '') or ''): return
    if 'mesh' in n and on:
        for p in j['meshes'][n['mesh']]['primitives']:
            if p.get('mode', 4) != 4: continue
            pos = acc(p['attributes']['POSITION']).astype(float); nor = acc(p['attributes']['NORMAL']).astype(float) if 'NORMAL' in p['attributes'] else np.tile([0, 1, 0.], (len(pos), 1))
            uv = acc(p['attributes']['TEXCOORD_0']).astype(float) if 'TEXCOORD_0' in p['attributes'] else np.zeros((len(pos), 2))
            idx = acc(p['indices']).astype(np.int64).reshape(-1) if 'indices' in p else np.arange(len(pos))
            wp = pos @ M[:3, :3].T + M[:3, 3]; Nm = np.linalg.inv(M[:3, :3]).T; wn = nor @ Nm.T; wn /= np.maximum(np.linalg.norm(wn, axis=1, keepdims=True), 1e-9)
            if np.linalg.det(M[:3, :3]) < 0: idx = idx.reshape(-1, 3)[:, ::-1].reshape(-1)
            b = buckets.setdefault(p.get('material', 0), {'P': [], 'N': [], 'U': [], 'I': [], 'o': 0})
            b['P'].append(wp); b['N'].append(wn); b['U'].append(uv); b['I'].append(idx + b['o']); b['o'] += len(wp)
    for c in n.get('children', []): walk(c, M, on)
c, sn = np.cos(np.radians(a.rot)), np.sin(np.radians(a.rot)); R0 = np.array([[c, 0, sn, 0], [0, 1, 0, 0], [-sn, 0, c, 0], [0, 0, 0, 1.]])
for r in j['scenes'][j.get('scene', 0)]['nodes']: walk(r, R0)
tot = sum(sum(len(i) for i in b['I']) // 3 for b in buckets.values()); print('source tris', tot)
def decimate(P, N, U, I, cells):
    lo = P.min(0); hi = P.max(0); ext = np.maximum(hi - lo, 1e-9); cs = ext.max() / cells
    key = np.floor((P - lo) / cs).astype(np.int64); uk = np.floor(U * 48).astype(np.int64) % 4096   # keep different UV islands apart so atlas textures survive
    k = ((key[:, 0] * 1000003 + key[:, 1] * 1009 + key[:, 2]) * 4096 + uk[:, 0]) * 4096 + uk[:, 1]
    uq, inv = np.unique(k, return_inverse=True); cnt = np.bincount(inv).astype(float)[:, None]
    nP = np.zeros((len(uq), 3)); nN = np.zeros((len(uq), 3)); nU = np.zeros((len(uq), 2))
    np.add.at(nP, inv, P); np.add.at(nN, inv, N); np.add.at(nU, inv, U); nP /= cnt; nU /= cnt; nN /= np.maximum(np.linalg.norm(nN, axis=1, keepdims=True), 1e-9)
    T = inv[I].reshape(-1, 3); ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2]); return nP, nN, nU, T[ok].reshape(-1)
os.makedirs(a.out, exist_ok=True); mats = []; blobs = []; lo = np.array([1e9] * 3); hi = np.array([-1e9] * 3)
def texfile(ti, alpha):
    t = j['textures'][ti]; im = j['images'][t['source']]
    img = Image.open(os.path.join(D, im['uri'])) if 'uri' in im else Image.open(__import__('io').BytesIO(bview(im['bufferView'])))
    img.thumbnail((a.tex, a.tex))
    if alpha: fn = '%s_%d.png' % (a.name, ti); img.convert('RGBA').save(os.path.join(a.out, fn), optimize=True)
    else: fn = '%s_%d.jpg' % (a.name, ti); img.convert('RGB').save(os.path.join(a.out, fn), quality=82)
    return fn
budget = a.tris
for mi, b in sorted(buckets.items()):
    P = np.concatenate(b['P']); N = np.concatenate(b['N']); U = np.concatenate(b['U']); I = np.concatenate(b['I'])
    if budget and tot > budget:
        want = max(60, int(len(I) // 3 * budget / tot)); cells = 24
        while True:
            P2, N2, U2, I2 = decimate(P, N, U, I, cells)
            if len(I2) // 3 >= want or cells > 4000: break
            cells = int(cells * 1.25) + 1
        # step back if far over
        P, N, U, I = P2, N2, U2, I2
    m = j['materials'][mi] if j.get('materials') else {}; pb = m.get('pbrMetallicRoughness', {}); bc = pb.get('baseColorFactor', [1, 1, 1, 1])
    alpha = m.get('alphaMode') in ('MASK', 'BLEND'); tex = None
    if 'baseColorTexture' in pb: tex = texfile(pb['baseColorTexture']['index'], alpha)
    mats.append({'name': m.get('name', 'm%d' % mi), 'color': bc, 'tex': tex, 'rough': pb.get('roughnessFactor', 0.7), 'metal': 0.0, 'ds': bool(m.get('doubleSided', False) or alpha), 'at': 1 if alpha else 0, 'n': len(P), 'ni': len(I)})
    P = P * a.scale + np.array([float(v) for v in a.shift.split(',')])
    lo = np.minimum(lo, P.min(0)); hi = np.maximum(hi, P.max(0))
    blobs.append(P.astype('<f4').tobytes() + N.astype('<f4').tobytes() + U.astype('<f4').tobytes() + I.astype('<u4').tobytes())
head = json.dumps({'mats': mats, 'bbox': [lo.tolist(), hi.tolist()]}).encode(); head += b' ' * ((-len(head)) % 4)   # float arrays after the header must be 4-aligned
open(os.path.join(a.out, a.name + '.bin'), 'wb').write(struct.pack('<I', len(head)) + head + b''.join(blobs))
print(a.name, 'tris', sum(m['ni'] for m in mats) // 3, 'size', [round(x, 2) for x in (hi - lo)], 'KB', sum(len(x) for x in blobs) // 1024)
