#!/usr/bin/env python3
"""Make a lighter copy of a game .bin model: python3 tools/binlod.py models/palm3d.bin 3000  (target triangle count, overwrites in place unless --out)."""
import sys, json, struct, numpy as np
src = sys.argv[1]; target = int(sys.argv[2]); out = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else src
d = open(src, 'rb').read(); k = struct.unpack('<I', d[:4])[0]; h = json.loads(d[4:4 + k]); off = 4 + k; mats = h['mats']; parts = []
for m in mats:
    n, ni = m['n'], m['ni']
    P = np.frombuffer(d, '<f4', n * 3, off).reshape(-1, 3).astype(float); off += n * 12
    N = np.frombuffer(d, '<f4', n * 3, off).reshape(-1, 3).astype(float); off += n * 12
    U = np.frombuffer(d, '<f4', n * 2, off).reshape(-1, 2).astype(float); off += n * 8
    I = np.frombuffer(d, '<u4', ni, off).astype(np.int64); off += ni * 4; parts.append([P, N, U, I])
total = sum(len(p[3]) // 3 for p in parts)
def dec(P, N, U, I, cells, uvc):
    lo = P.min(0); hi = P.max(0); cs = max((hi - lo).max(), 1e-9) / cells
    key = np.floor((P - lo) / cs).astype(np.int64); uk = np.floor(U * uvc).astype(np.int64) % 4096
    kk = ((key[:, 0] * 1000003 + key[:, 1] * 1009 + key[:, 2]) * 4096 + uk[:, 0]) * 4096 + uk[:, 1]
    uq, inv = np.unique(kk, return_inverse=True); cnt = np.bincount(inv).astype(float)[:, None]
    nP = np.zeros((len(uq), 3)); nN = np.zeros((len(uq), 3)); nU = np.zeros((len(uq), 2))
    np.add.at(nP, inv, P); np.add.at(nN, inv, N); np.add.at(nU, inv, U); nP /= cnt; nU /= cnt; nN /= np.maximum(np.linalg.norm(nN, axis=1, keepdims=True), 1e-9)
    T = inv[I].reshape(-1, 3); ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2]); return nP, nN, nU, T[ok].reshape(-1)
res = []
for P, N, U, I in parts:
    want = max(60, int(target * (len(I) // 3) / total)); cells = 200; best = (P, N, U, I)
    for _ in range(14):
        r = dec(P, N, U, I, cells, 64); t = len(r[3]) // 3; best = r
        if t <= want: break
        cells = int(cells * 0.8)
    res.append(best)
blobs = []; nm = []
for m, (P, N, U, I) in zip(mats, res):
    m = dict(m); m['n'] = len(P); m['ni'] = len(I); nm.append(m)
    blobs.append(P.astype('<f4').tobytes() + N.astype('<f4').tobytes() + U.astype('<f4').tobytes() + I.astype('<u4').tobytes())
h['mats'] = nm; head = json.dumps(h).encode(); head += b' ' * ((-len(head)) % 4)
open(out, 'wb').write(struct.pack('<I', len(head)) + head + b''.join(blobs))
print(src, total, '->', sum(len(r[3]) // 3 for r in res))
