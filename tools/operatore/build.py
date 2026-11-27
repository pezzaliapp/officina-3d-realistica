"""Costruisce operatore.glb dai dati CC0 di MakeHuman: corpo maschile, tuta (helper-tights), scarpe, scheletro ridotto."""
import json, struct, sys
import numpy as np
from scipy.spatial import ConvexHull
D = sys.argv[1]; OUT = sys.argv[2]

# ---------- OBJ ----------
V = []; faces = []; grp = None
for line in open(D + '/3dobjs/base.obj'):
    p = line.split()
    if not p: continue
    if p[0] == 'v': V.append([float(x) for x in p[1:4]])
    elif p[0] == 'g': grp = p[1]
    elif p[0] == 'f': faces.append((grp, [int(t.split('/')[0]) - 1 for t in p[1:]]))
V = np.array(V)
print('vertici', len(V), 'facce', len(faces))

# ---------- forma: uomo adulto ----------
def target(name, w=1.0):
    for line in open(D + '/targets/macrodetails/' + name + '.target'):
        if line.startswith('#') or not line.strip(): continue
        i, dx, dy, dz = line.split()
        V[int(i)] += w * np.array([float(dx), float(dy), float(dz)])
target('universal-male-young-averagemuscle-averageweight')
target('caucasian-male-young')

# ---------- scheletro e pesi ----------
sk = json.load(open(D + '/rigs/default.mhskel'))
W = json.load(open(D + '/rigs/default_weights.mhw'))['weights']
joint = lambda n: V[sk['joints'][n]].mean(axis=0)
bones = sk['bones']
KEEP = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'neck03', 'head']
for s in ['L', 'R']:
    KEEP += [f'{b}.{s}' for b in ['clavicle', 'shoulder01', 'upperarm01', 'lowerarm01', 'wrist', 'pelvis', 'upperleg01', 'lowerleg01', 'foot',
             'metacarpal1', 'metacarpal2', 'metacarpal3', 'metacarpal4', 'finger1-1', 'finger1-2', 'finger1-3'] + [f'finger{i}-{j}' for i in range(2, 6) for j in range(1, 4)]]
KEEP = [b for b in KEEP if b in bones]
def kept(b):
    while b not in KEEP: b = bones[b]['parent']
    return b
# ordine: genitori prima dei figli
order = []
def visit(b):
    if b in order: return
    p = bones[b]['parent']
    if p: visit(kept(p))
    order.append(b)
for b in KEEP: visit(b)
idx = {b: i for i, b in enumerate(order)}
parent = {b: (kept(bones[b]['parent']) if bones[b]['parent'] else None) for b in order}
print('ossa', len(order))

n = len(V)
wsum = {}
for b, lst in W.items():
    k = idx[kept(b)]
    for i, w in lst: wsum.setdefault(i, {}); wsum[i][k] = wsum[i].get(k, 0) + w
JN = np.zeros((n, 4), np.uint16); JW = np.zeros((n, 4), np.float32)
dom = np.zeros(n, int)
for i in range(n):
    it = sorted(wsum.get(i, {0: 1.0}).items(), key=lambda t: -t[1])[:4]
    s = sum(w for _, w in it) or 1
    for k, (j, w) in enumerate(it): JN[i, k] = j; JW[i, k] = w / s
    dom[i] = it[0][0]

# ---------- metri, piedi a terra, sguardo verso -z ----------
body_v = sorted({i for g, f in faces if g == 'body' for i in f})
y0 = V[body_v, 1].min(); H = V[body_v, 1].max() - y0
S = 1.76 / H
cx = joint(bones['root']['head'])
def tr(P): 
    Q = (P - np.array([cx[0], y0, cx[2]])) * S
    return Q * np.array([-1, 1, -1])
P = tr(V)
head_pos = {b: tr(joint(bones[b]['head'])) for b in order}
tail_pos = {b: tr(joint(bones[b]['tail'])) for b in order}

def tris(fl):
    out = []
    for f in fl:
        out.append([f[0], f[1], f[2]])
        if len(f) == 4: out.append([f[0], f[2], f[3]])
    return np.array(out)
def normals(P, T):
    N = np.zeros_like(P)
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for k in range(3): np.add.at(N, T[:, k], fn)
    l = np.linalg.norm(N, axis=1); l[l == 0] = 1
    return N / l[:, None]

name = lambda i: order[i]
is_foot = np.array([name(d).startswith('foot') for d in dom])
skin_bone = lambda b: b in ('head', 'neck01', 'neck02', 'neck03') or b.startswith(('wrist', 'finger', 'metacarpal'))
is_skin = np.array([skin_bone(name(d)) for d in dom])

prims = []
def add(label, T, color, rough, inflate=0.0, Psrc=P):
    T = np.asarray(T)
    Nall = normals(Psrc, T)
    used = np.unique(T)
    remap = -np.ones(len(Psrc), int); remap[used] = np.arange(len(used))
    pos = (Psrc[used] + Nall[used] * inflate).astype(np.float32)
    T2 = remap[T]
    nor = normals(pos.astype(float), T2).astype(np.float32)
    prims.append(dict(label=label, pos=pos, nor=nor, jn=JN[used] if Psrc is P else None, jw=JW[used] if Psrc is P else None, idx=T2.astype(np.uint32), color=color, rough=rough))
    return prims[-1]

body = [f for g, f in faces if g == 'body']
# pelle: testa, collo, mani (più un margine sotto la tuta); niente piedi
skinF = [f for f in body if any(is_skin[i] for i in f) and not any(is_foot[i] for i in f)]
add('pelle', tris(skinF), [0.52, 0.31, 0.22, 1], 0.6)
# tuta da lavoro: la calzamaglia di riferimento di MakeHuman, gonfiata di qualche millimetro
tight = [f for g, f in faces if g == 'helper-tights' and not any(is_foot[i] for i in f)]
tightT = tris(tight)
# il verso delle facce deve guardare fuori: si controlla con il baricentro
add('tuta', tightT, [0.022, 0.045, 0.10, 1], 0.9, inflate=0.017)
# occhi
eyes = [f for g, f in faces if g in ('helper-l-eye', 'helper-r-eye')]
add('occhi', tris(eyes), [0.03, 0.02, 0.015, 1], 0.25)
# berretto: la calotta del cranio gonfiata, più la visiera (rigida sulla testa)
ytop = P[body_v, 1].max()
headv = np.array([i for i in body_v if name(dom[i]) == 'head'])
ycap = ytop - 0.085
capF = [f for f in body if all(P[i, 1] > ycap and name(dom[i]) == 'head' for i in f)]
add('berretto', tris(capF), [0.015, 0.018, 0.022, 1], 0.75, inflate=0.008)
front = P[[i for f in capF for i in f]]
zf = front[:, 2].min(); xc = 0.0
vb = np.array([[x, y, z] for x in (-0.07, 0.07) for y in (ycap + 0.004, ycap + 0.014) for z in (zf - 0.075, zf + 0.03)])
hb = ConvexHull(vb); Tb = hb.simplices.copy(); cb = vb.mean(axis=0)
for k, t in enumerate(Tb):
    if np.dot(np.cross(vb[t[1]] - vb[t[0]], vb[t[2]] - vb[t[0]]), vb[t[0]] - cb) < 0: Tb[k] = t[::-1]
posb = vb[Tb.reshape(-1)].astype(np.float32)
fnb = np.cross(vb[Tb[:, 1]] - vb[Tb[:, 0]], vb[Tb[:, 2]] - vb[Tb[:, 0]]); fnb /= np.linalg.norm(fnb, axis=1)[:, None]
jnb = np.zeros((len(posb), 4), np.uint16); jnb[:, 0] = idx['head']; jwb = np.zeros((len(posb), 4), np.float32); jwb[:, 0] = 1
visiera = dict(label='visiera', pos=posb, nor=np.repeat(fnb, 3, axis=0).astype(np.float32), jn=jnb, jw=jwb, idx=np.arange(len(posb), dtype=np.uint32), color=[0.015, 0.018, 0.022, 1], rough=0.75)
# scarpe antinfortunistiche: involucro convesso del piede, un poco più grande, rigido sull'osso del piede
for s in ['L', 'R']:
    fb = idx[f'foot.{s}']
    vi = np.array([i for i in body_v if dom[i] == fb or name(dom[i]).startswith('foot.' + s)])
    pts = P[vi]
    c = pts.mean(axis=0)
    pts = c + (pts - c) * np.array([1.3, 1.25, 1.12]) + np.array([0, 0.012, 0])
    pts[:, 1] = np.maximum(pts[:, 1], 0.0)
    # suola piatta: si aggiungono i punti proiettati a terra
    base = pts.copy(); base[:, 1] = 0.0
    allp = np.vstack([pts, base])
    hull = ConvexHull(allp)
    T = hull.simplices.copy()
    hc = allp.mean(axis=0)
    for k, t in enumerate(T):
        nrm = np.cross(allp[t[1]] - allp[t[0]], allp[t[2]] - allp[t[0]])
        if np.dot(nrm, allp[t[0]] - hc) < 0: T[k] = t[::-1]
    # facce piatte: vertici non condivisi
    pos = allp[T.reshape(-1)].astype(np.float32)
    fn = np.cross(allp[T[:, 1]] - allp[T[:, 0]], allp[T[:, 2]] - allp[T[:, 0]]); fn /= np.linalg.norm(fn, axis=1)[:, None]
    nor = np.repeat(fn, 3, axis=0).astype(np.float32)
    jn = np.zeros((len(pos), 4), np.uint16); jn[:, 0] = fb
    jw = np.zeros((len(pos), 4), np.float32); jw[:, 0] = 1
    prims.append(dict(label='scarpa' + s, pos=pos, nor=nor, jn=jn, jw=jw, idx=np.arange(len(pos), dtype=np.uint32), color=[0.012, 0.012, 0.014, 1], rough=0.5))

# verso delle facce: se le normali guardano dentro, si girano i triangoli
prims.append(visiera)
for p in prims[:4]:
    c = p['pos'].mean(axis=0)
    out = np.einsum('ij,ij->i', p['nor'], p['pos'] - c).mean()
    if out < 0:
        p['idx'] = p['idx'][:, ::-1].copy(); p['nor'] = -p['nor']
        print('girate le facce di', p['label'])
for p in prims: p['idx'] = p['idx'].reshape(-1)

# ---------- GLB ----------
buf = bytearray(); views = []; accs = []
def push(arr, target=None, comp=None, typ=None, minmax=False):
    while len(buf) % 4: buf.append(0)
    b = arr.tobytes(); views.append(dict(buffer=0, byteOffset=len(buf), byteLength=len(b), **({'target': target} if target else {})))
    buf.extend(b)
    a = dict(bufferView=len(views) - 1, componentType=comp, count=len(arr) if arr.ndim > 1 else len(arr), type=typ)
    if minmax: a['min'] = arr.min(axis=0).tolist(); a['max'] = arr.max(axis=0).tolist()
    accs.append(a); return len(accs) - 1
mats = []; gprims = []
for p in prims:
    mats.append(dict(name=p['label'], pbrMetallicRoughness=dict(baseColorFactor=p['color'], metallicFactor=0.0, roughnessFactor=p['rough'])))
    gprims.append(dict(attributes=dict(POSITION=push(p['pos'], 34962, 5126, 'VEC3', True), NORMAL=push(p['nor'], 34962, 5126, 'VEC3'),
        JOINTS_0=push(p['jn'].astype(np.uint16), 34962, 5123, 'VEC4'), WEIGHTS_0=push(p['jw'].astype(np.float32), 34962, 5126, 'VEC4')),
        indices=push(p['idx'].astype(np.uint32), 34963, 5125, 'SCALAR'), material=len(mats) - 1))
ibm = np.zeros((len(order), 16), np.float32)
nodes = []
for i, b in enumerate(order):
    h = head_pos[b]; pb = parent[b]
    t = h - (head_pos[pb] if pb else 0)
    nodes.append(dict(name=b, translation=[float(x) for x in t], children=[idx[c] for c in order if parent[c] == b], extras=dict(coda=[float(x) for x in tail_pos[b]])))
    m = np.eye(4, dtype=np.float32); m[3, :3] = -h; ibm[i] = m.reshape(-1)
for nd in nodes:
    if not nd['children']: del nd['children']
iacc = push(ibm, None, 5126, 'MAT4')
nodes.append(dict(name='operatore', mesh=0, skin=0))
gltf = dict(asset=dict(version='2.0', generator='officina-3d: da MakeHuman (CC0)', copyright='Corpo e scheletro: MakeHuman, CC0 1.0'),
    scene=0, scenes=[dict(nodes=[idx['root'], len(nodes) - 1])], nodes=nodes,
    meshes=[dict(name='operatore', primitives=gprims)], materials=mats,
    skins=[dict(joints=list(range(len(order))), inverseBindMatrices=iacc, skeleton=idx['root'])],
    accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(buf))])
js = json.dumps(gltf, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
while len(buf) % 4: buf.append(0)
with open(OUT, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
    f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
    f.write(struct.pack('<II', len(buf), 0x004E4942)); f.write(buf)
print('scritto', OUT, (12 + 16 + len(js) + len(buf)) // 1024, 'kB', {p['label']: (len(p['pos']), len(p['idx']) // 3) for p in prims})
for b in ['head', 'upperarm01.R', 'lowerarm01.R', 'wrist.R', 'upperleg01.R', 'lowerleg01.R', 'foot.R', 'spine05', 'spine01', 'neck01']:
    print(b, np.round(head_pos[b], 3), '<-', parent[b])
