"""選手2人の3Dモデルを作る。実行：python tools/people.py <MPFBのdataフォルダ> <出力先> [確認画像の出力先]
人体の形、体型の差分、骨格の重みは MakeHuman / MPFB の素材（CC0）。服、靴、髪、色はここで作る。必要：bpy, numpy, scipy"""
import bpy, bmesh, gzip, json, sys, os, math, struct
import numpy as np
from scipy.spatial import ConvexHull
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

DATA, OUT = sys.argv[1], sys.argv[2]
BONES = ['pelvis', 'spine1', 'spine2', 'spine3', 'neck', 'head', 'claL', 'uaL', 'faL', 'haL', 'claR', 'uaR', 'faR', 'haR', 'thL', 'caL', 'ftL', 'thR', 'caR', 'ftR', 'tail']
BI = {b: i for i, b in enumerate(BONES)}
MAP = {'Root': 'pelvis', 'pelvis': 'pelvis', 'spine_01': 'spine1', 'spine_02': 'spine2', 'spine_03': 'spine3', 'neck_01': 'neck', 'head': 'head'}
for s, S in (('_l', 'L'), ('_r', 'R')):
    MAP.update({'clavicle' + s: 'cla' + S, 'upperarm' + s: 'ua' + S, 'lowerarm' + s: 'fa' + S, 'hand' + s: 'ha' + S, 'thigh' + s: 'th' + S, 'calf' + s: 'ca' + S, 'foot' + s: 'ft' + S, 'ball' + s: 'ft' + S})
    for f in ('thumb', 'index', 'middle', 'ring', 'pinky'):
        for k in '123': MAP[f'{f}_0{k}{s}'] = 'ha' + S

# ---------- 読み込み ----------
V0, F, cur = [], {}, None
for l in open(f'{DATA}/3dobjs/base.obj'):
    p = l.split()
    if not p: continue
    if p[0] == 'v': V0.append([float(x) for x in p[1:4]])
    elif p[0] == 'g': cur = p[1]
    elif p[0] == 'f': F.setdefault(cur, []).append([int(x.split('/')[0]) - 1 for x in p[1:]])
V0 = np.array(V0)
WG = json.load(open(f'{DATA}/rigs/standard/weights.game_engine.json'))['weights']

def target(path):
    d = np.zeros_like(V0)
    for l in gzip.open(f'{DATA}/targets/{path}.target.gz', 'rt'):
        if l[0] == '#' or not l.strip(): continue
        i, x, y, z = l.split()[:4]; d[int(i)] = float(x), float(y), float(z)
    return d

def smoothstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def srgb(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])

def body(g, race, muscle, height, extra=()):
    v = V0.copy()
    for r, w in race.items(): v += w * target(f'macrodetails/{r}-{g}-young')
    for m, w in muscle.items():
        v += w * target(f'macrodetails/universal-{g}-young-{m}muscle-averageweight')
        try: v += w * .8 * target(f'macrodetails/proportions/{g}-young-{m}muscle-averageweight-idealproportions')
        except FileNotFoundError: pass
    for t, w in extra: v += w * target(t)
    v *= .1
    ids = np.unique(np.concatenate(F['body']))
    s = height / np.ptp(v[ids, 1]); v *= s
    v[:, 1] -= v[ids, 1].min(); v[:, 2] -= v[np.unique(np.concatenate(F['joint-pelvis']))].mean(0)[2]
    J = {k[6:]: v[np.unique(np.concatenate(f))].mean(0) for k, f in F.items() if k.startswith('joint-')}
    body.scale = .1 * s
    return v, J

U = 'expression/units/caucasian/'
B2 = lambda n, w: {n.replace('*', x): w for x in ('left', 'right')}
FACES = {   # 顔の部分ごとの動き。表情への組み合わせは js/moves.js。口を結ぶ press は癖の印なので、ほかの表情では使わない
  'browIn': B2('eyebrows-*-inner-up', 1.0),
  'browDn': {**B2('eyebrows-*-down', 1.0), 'nose-compression': .25},
  'browR': {'eyebrows-right-up': .8, 'eyebrows-right-extern-up': .8},
  'browL': {'eyebrows-left-up': .8, 'eyebrows-left-extern-up': .8},
  'wide': B2('eye-*-opened-up', 1.0),
  'squint': B2('eye-*-slit', .55),
  'smile': {'mouth-corner-puller': 1.0, **B2('eye-*-slit', .22)},
  'frown': {'mouth-depression': .9},
  'open': {'mouth-open': .75},
  'grit': {'mouth-retraction': .5, 'mouth-upward-retraction': .8, 'mouth-parling': .6, **B2('nose-*-elevation', .6)},
  'breath': {'mouth-parling': .7, **B2('nose-*-dilatation', .9)},
  'press': {'mouth-depression': .25},   # 口を結ぶ。くちびるの巻き込みは face_moves で足す
  'blink': B2('eye-*-closure', 1.0),
}

def curl(v, J, side, amount):
    """指を曲げる。形に焼き込む"""
    s = side.lower(); suffix = '_' + s
    across = J[f'{s}-finger-5-1'] - J[f'{s}-finger-2-1']; across /= np.linalg.norm(across)
    fd = J[f'{s}-finger-3-4'] - J[f'{s}-finger-3-1']; fd /= np.linalg.norm(fd)
    palm = np.cross(fd, across); inward = np.array([-1 if side == 'L' else 1, -.3, 0])
    if palm @ inward < 0: palm = -palm
    rot = lambda ax, a: np.eye(3) + math.sin(a) * K(ax) + (1 - math.cos(a)) * K(ax) @ K(ax)
    K = lambda a: np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    out = v.copy()
    for n, name in ((1, 'thumb'), (2, 'index'), (3, 'middle'), (4, 'ring'), (5, 'pinky')):
        ax = np.cross(fd, palm); ax /= np.linalg.norm(ax)
        if n == 1: ax = -np.cross(palm, J[f'{s}-finger-1-4'] - J[f'{s}-finger-1-2']); ax = ax / np.linalg.norm(ax)
        ang = amount * (.45 if n == 1 else 1)
        M = np.eye(4); 
        for k in (1, 2, 3):
            p = J[f'{s}-finger-{n}-{k}']; R = np.eye(4); R[:3, :3] = rot(ax, ang * (.9, 1.15, .7)[k - 1]); R[:3, 3] = p - R[:3, :3] @ p
            M = M @ R
            for i, w in WG[f'{name}_0{k}{suffix}']: out[i] += w * (M[:3, :3] @ v[i] + M[:3, 3] - v[i])
    return out

W = np.zeros((len(V0), len(BONES)))
for g, l in WG.items():
    for i, w in l: W[i, BI[MAP[g]]] += w
W[W.sum(1) == 0, BI['head']] = 1; W /= W.sum(1, keepdims=True)

# ---------- 部品 ----------
def make(name, v, faces, w=None):
    """頂点の番号は詰め直す。重みは頂点グループに入れる"""
    ids = np.unique(np.concatenate([np.array(f) for f in faces])); m = {a: b for b, a in enumerate(ids)}
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v[i]) for i in ids], [], [[m[i] for i in f] for f in faces]); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    ww = (W if w is None else w)[ids]
    for b in BONES: o.vertex_groups.new(name=b)
    for j in range(len(ids)):
        for b in np.nonzero(ww[j] > .004)[0]: o.vertex_groups[int(b)].add([j], float(ww[j, b]), 'REPLACE')
    return o

def edit(o, fn):
    bm = bmesh.new(); bm.from_mesh(o.data); fn(bm); bm.normal_update(); bm.to_mesh(o.data); bm.free(); o.data.update()
def cut(bm, co, no):
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=Vector(co), plane_no=Vector(no), dist=1e-5)
def drop(bm, test): bmesh.ops.delete(bm, geom=[f for f in bm.faces if test(f.calc_center_median())], context='FACES')
def smooth(bm, n, f=.5):
    for _ in range(n): bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=f, use_axis_x=True, use_axis_y=True, use_axis_z=True)
def inflate(bm, fn):
    bm.normal_update(); n = [(v, v.normal.copy()) for v in bm.verts]
    for v, q in n: v.co += q * fn(v.co)
def folds(bm, amp, sc=9, seed=0):
    bm.normal_update()
    for v, q in [(v, v.normal.copy()) for v in bm.verts]:
        p = v.co * sc + Vector((seed, 0, 0)); a = noise.noise(Vector((p.x * 1.6, p.y * .55 + p.x * .8, p.z * 1.6)))
        v.co += q * amp * (1 - abs(a) * 3.2)
def hem(bm, depth=.012):
    """布の端を内側へ折り返し、厚みに見せる"""
    e = [e for e in bm.edges if e.is_boundary]; r = bmesh.ops.extrude_edge_only(bm, edges=e)
    vs = [g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)]
    bm.normal_update()
    for v in vs:
        src = [x.other_vert(v) for x in v.link_edges if x.other_vert(v) not in vs]
        if src: v.co = src[0].co - src[0].normal * depth

def paint(o, fn):
    a = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    n = [v.normal for v in o.data.vertices]
    for i, v in enumerate(o.data.vertices): c = np.clip(fn(v.co, n[i]), 0, 1); a.data[i].color = (*[float(x) for x in c], 1)
def decimate(o, ratio, keep=None):
    """keep が真の所は、面を粗くしない"""
    if ratio >= 1: return
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio
    if keep:
        g = o.vertex_groups.new(name='thin'); g.add([v.index for v in o.data.vertices if not keep(v.co)], 1, 'REPLACE'); m.vertex_group = 'thin'; m.vertex_group_factor = 10
    m.use_symmetry = False # m.use_symmetry = False
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='d')

def person(kind):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    fem = kind == 'server'
    if fem: v, J = body('female', {'caucasian': .55, 'african': .45}, {'average': .45, 'max': .55}, 1.77, [('breast/female-young-averagemuscle-averageweight-mincup-averagefirmness', .7)])
    else: v, J = body('male', {'caucasian': .5, 'asian': .5}, {'average': .5, 'max': .5}, 1.83)
    v = curl(v, J, 'R', 1.12 if fem else 1.12); v = curl(v, J, 'L', .55 if fem else .5)
    skin = srgb('b98260') if fem else srgb('c79371'); hairc = srgb('2b1c15') if fem else srgb('1d1714')
    top = srgb('f3f1ea') if fem else srgb('24507d'); low = srgb('28374f') if fem else srgb('ecebe6'); shoe = srgb('f2f0ec')
    eye = (J['l-eye'] + J['r-eye']) / 2; hipY = J['l-upper-leg'][1]; kneeY = J['l-knee'][1]; ankY = J['l-ankle'][1]
    parts = []; base0 = v.copy(); person.base = {'skin': skin, 'hair': hairc, 'top': top, 'low': low, 'band': srgb('f7f5ef') if fem else srgb('e9e7e0')}
    bodyF = F['body']; C = lambda f: v[f].mean(0)
    armT = {s: (J[f'{s}-shoulder'], J[f'{s}-elbow'] - J[f'{s}-shoulder']) for s in 'lr'}
    def at(p, s): a, d = armT[s]; return float((np.array(p) - a) @ d / (d @ d))
    side = lambda p: 'l' if p[0] > 0 else 'r'
    near = lambda p, s: at(p, s) > .8 or np.linalg.norm(np.array(p) - armT[s][0] - armT[s][1] * at(p, s)) < .095   # 脇腹を腕と取り違えない
    shX = J['l-shoulder'][0]; sleeve = .40 if fem else .62; neckY = J['neck'][1]
    onArm = lambda p: abs(p[0]) > shX * .93 and p[1] > hipY + .05
    waist = hipY + (.17 if fem else .06); shortT = .30 if fem else .80   # 太もものどこまで覆うか
    shortY = hipY + (kneeY - hipY) * shortT
    nk = J['neck']; crx, crz, coz = (.088, .092, .030) if fem else (.076, .078, .018)
    collar = lambda c: 9 if c[1] < nk[1] - .16 else math.hypot(c[0] / crx, (c[2] - nk[2] - coz) / crz)   # えりぐり
    # 肌。服の下は捨てる
    def hidden(p):
        if p[1] < ankY + .055: return True
        if shortY + .035 < p[1] < waist + .04 and not onArm(p): return True
        if onArm(p): return at(p, side(p)) < sleeve - .09
        return waist < p[1] < nk[1] + .05 - 1.2 * max(0, p[2] - nk[2] - .05) and collar(p) > 1.22 and p[1] < eye[1] - .13
    o = make('skin', v, [f for f in bodyF if not hidden(C(f))]); parts.append(o)
    lip = np.linalg.norm(target('mouth/mouth-lowerlip-volume-incr'), axis=1) + np.linalg.norm(target('mouth/mouth-upperlip-volume-incr'), axis=1); lip /= lip.max()
    from mathutils.kdtree import KDTree
    kd = KDTree(len(bodyF) * 0 + 13380); [kd.insert(Vector(v[i]), i) for i in range(13380)]; kd.balance()
    def skinC(p, n):
        c = skin.copy(); q = np.array(p); r = 0
        for k, rad, a in (('l-elbow', .05, .5), ('r-elbow', .05, .5), ('l-knee', .07, .4), ('r-knee', .07, .4), ('l-finger-3-2', .035, .5), ('r-finger-3-2', .035, .5)): r += a * math.exp(-((np.linalg.norm(q - J[k]) / rad) ** 2))
        for s in (1, -1): r += .55 * math.exp(-(((q[0] - s * .042) / .02) ** 2 + ((q[1] - eye[1] + .04) / .02) ** 2)) * (q[2] > eye[2] - .03)
        r += .5 * math.exp(-((q[0] / .014) ** 2 + ((q[1] - eye[1] + .045) / .016) ** 2)) * (q[2] > eye[2])
        c = c * (1 - r * np.array([.02, .16, .17])); c = c * (1 + .05 * noise.noise(Vector(p) * 38) + .06 * noise.noise(Vector(p) * 9))
        L = lip[kd.find(p)[1]]; c = c * (1 - np.clip(L * 1.5, 0, 1) * np.array([.18, .42, .40]))
        for s in (1, -1):  # まぶたの際
            d = np.linalg.norm((q - np.array([s * abs(J['l-eye'][0]), eye[1] + .004, eye[2] + .012])) * [1, 1.7, 1]); c = c * (1 - .28 * math.exp(-(d / .016) ** 2))
        return c
    paint(o, skinC); decimate(o, .5, lambda p: p.y > eye[1] - .085 and p.z > eye[2] - .045)
    o.vertex_groups.remove(o.vertex_groups['thin'])
    tv = BVHTree.FromPolygons([tuple(x) for x in v[:13380]], bodyF)
    tights = [f for f in F['helper-tights']]
    # 上着
    o = make('top', v, tights)
    def f(bm):
        y = waist - (-.004 if fem else .12); cut(bm, (0, y, 0), (0, 1, 0)); drop(bm, lambda c: c.y < y and not (onArm(c) and c.y > hipY + .1) )
        for s in 'lr':
            a, d = armT[s]; cut(bm, a + d * sleeve, d); drop(bm, lambda c, s=s: side(c) == s and onArm(c) and at(c, s) > sleeve and near(c, s))
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True); drop(bm, lambda c: collar(c) < 1)
        for s in 'lr':
            a, d = armT[s]; cut(bm, a + d * (sleeve - .14), d)
        smooth(bm, 26 if fem else 40)
        for _ in range(8): bmesh.ops.smooth_vert(bm, verts=[q for q in bm.verts if q.is_boundary], factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        inflate(bm, lambda c: .004 + .005 * float(smoothstep(waist, waist + .06, c.y)) if fem else .013 + .02 * float(smoothstep(1.35, 1.0, c.y)))
        if not fem:  # 背中側のすそは、体の溝に沿わせず布らしく渡す
            low_ = [q for q in bm.verts if q.co.y < waist + .06 and q.co.z < 0]; zs = [(q.co.y, q.co.z) for q in low_]
            zl = {q: min([z for yy, z in zs if abs(yy - q.co.y) < .012] or [q.co.z]) for q in low_}
            for q in low_: q.co.z += (zl[q] - q.co.z) * float(smoothstep(.115, .05, abs(q.co.x))) * float(smoothstep(waist + .06, waist, q.co.y))
        folds(bm, .003 if fem else .007, 8, 3)
        for s in 'lr':  # そで口とすそを、まっすぐ切りそろえる
            a, d = armT[s]; k = sleeve - .05; cut(bm, a + d * k, d); drop(bm, lambda c, s=s: side(c) == s and onArm(c) and at(c, s) > k and near(c, s))
        if not fem: cut(bm, (0, y + .025, 0), (0, 1, 0)); drop(bm, lambda c: c.y < y + .025 and abs(c.x) < shX * 1.3)
        hem(bm)
    edit(o, f)
    trim = srgb('d2503c') if fem else srgb('e9e7e0')
    def topC(p, n):
        return top
    paint(o, topC); decimate(o, .32); parts.append(o)
    # 下。女子はスカートと短い下ばき
    o = make('shorts', v, tights)
    def f(bm):
        cut(bm, (0, waist + (.015 if fem else -.07), 0), (0, 1, 0)); drop(bm, lambda c: c.y > waist + (.015 if fem else -.07))
        y = shortY + (.03 if fem else 0); cut(bm, (0, y, 0), (0, 1, 0)); drop(bm, lambda c: c.y < y or abs(c.x) > .36)
        smooth(bm, 6)
        if fem: inflate(bm, lambda c: .004)
        else:
            inflate(bm, lambda c: .009)
            for q in bm.verts:
                k = float(smoothstep(hipY + .02, shortY, q.co.y)); s = 'l' if q.co.x > 0 else 'r'; ax = J[f'{s}-upper-leg'] + (J[f'{s}-knee'] - J[f'{s}-upper-leg']) * ((hipY - q.co.y) / (hipY - kneeY))
                q.co.x = ax[0] + (q.co.x - ax[0]) * (1 + .24 * k); q.co.z = ax[2] + (q.co.z - ax[2]) * (1 + .3 * k)
                if s == 'l': q.co.x = max(q.co.x, .004)
                else: q.co.x = min(q.co.x, -.004)
            folds(bm, .006, 9, 7)
        hem(bm)
    edit(o, f); paint(o, lambda p, n: low * (.75 if fem else 1)); decimate(o, .7); parts.append(o)
    if fem:
        o = make('skirt', v, F['helper-skirt'])
        def f(bm):
            y = hipY + (kneeY - hipY) * .40; cut(bm, (0, y, 0), (0, 1, 0)); drop(bm, lambda c: c.y < y)
            cut(bm, (0, waist + .02, 0), (0, 1, 0)); drop(bm, lambda c: c.y > waist + .02)
            bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.y - e.verts[1].co.y) < .008], cuts=2)
            cz = J['pelvis'][2]
            for q in bm.verts:  # ひだ
                k = float(smoothstep(waist, y, q.co.y)); a = math.atan2(q.co.x, q.co.z - cz); r = math.hypot(q.co.x, q.co.z - cz) + .017 + k * (.012 + .011 * math.sin(a * 22)); q.co.x = math.sin(a) * r; q.co.z = cz + math.cos(a) * r
            hem(bm, .006)
        edit(o, f); paint(o, lambda p, n: low); parts.append(o)
    # 靴下と靴
    foot = [f for f in bodyF if C(f)[1] < ankY + .14]
    o = make('socks', v, foot)
    def f(bm):
        y = ankY + (.075 if fem else .11); cut(bm, (0, y, 0), (0, 1, 0)); drop(bm, lambda c: c.y > y or c.y < ankY - .02); inflate(bm, lambda c: .005); hem(bm)
    edit(o, f); paint(o, lambda p, n: srgb('f5f4f0')); decimate(o, .6); parts.append(o)
    # 靴：つま先側とかかと側をそれぞれ包み、1つの面にまとめてならす
    bm = bmesh.new()
    for sd in (1, -1):
        pts = [v[k] for k in np.unique(np.concatenate(foot)) if v[k][0] * sd > 0 and v[k][1] < ankY + .012 - .3 * (v[k][2] - J['l-ankle'][2])]; z = [p[2] for p in pts]; z0, z1 = min(z), max(z)
        for a, b in ((0, .42), (.25, .62), (.5, .82), (.68, 1)):
            q = np.array([(p[0], p[1] if p[1] > .02 else -.004, p[2]) for p in pts if a <= (p[2] - z0) / (z1 - z0) <= b]); h = ConvexHull(q, qhull_options='QJ'); c0 = q.mean(0); vm = {k: bm.verts.new(q[k]) for k in h.vertices}
            for t in h.simplices:
                n_ = np.cross(q[t[1]] - q[t[0]], q[t[2]] - q[t[0]]); t = t if n_ @ (q[t[0]] - c0) > 0 else t[::-1]; bm.faces.new([vm[k] for k in t])
    me = bpy.data.meshes.new('shoes'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('shoes', me); bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .006; bpy.ops.object.modifier_apply(modifier='r')
    def f(bm):
        smooth(bm, 9); inflate(bm, lambda c: .008)
        for q in bm.verts:
            if q.co.y < .012: q.co.y = -.012 + (q.co.y + .012) * .3
    edit(o, f)
    for b in BONES: o.vertex_groups.new(name=b)
    for q in o.data.vertices: o.vertex_groups['ftL' if q.co.x > 0 else 'ftR'].add([q.index], 1, 'REPLACE')
    accent = srgb('d2503c') if fem else srgb('2f6fa8')
    paint(o, lambda p, n: srgb('3c4046') if p.y < -.006 else srgb('ffffff') if p.y < .012 else accent if (p.z < J['l-ankle'][2] - .022 and p.y > .03) or (abs(n.x) > .5 and abs(p.y - .042 - .25 * (p.z - J['l-ankle'][2] - .05)) < .007 and p.z < J['l-ankle'][2] + .09) else shoe)
    decimate(o, .3); parts.append(o)
    # 目
    for s in 'lr':
        ids = np.unique(np.concatenate(F[f'helper-{s}-eye'])); c = v[ids].mean(0); r = np.ptp(v[ids], axis=0)[:2].mean() / 2
        me = bpy.data.meshes.new('eye'); bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=28, radius=r)
        for q in bm.verts: q.co = Vector((q.co.x, q.co.y * -0 + q.co.y, q.co.z))
        drop(bm, lambda x: x.z < 0); bm.to_mesh(me); bm.free(); me.transform(__import__('mathutils').Matrix.Translation(Vector(c)))
        o = bpy.data.objects.new('eye', me); bpy.context.scene.collection.objects.link(o)
        for b in BONES: o.vertex_groups.new(name=b)
        o.vertex_groups['head'].add(range(len(me.vertices)), 1, 'REPLACE')
        def eyeC(p, n, c=c, r=r):
            a = math.acos(max(-1, min(1, (p.z - c[2]) / r))); up = (p.y - c[1]) / r
            k = srgb('0b0a0a') if a < .19 else srgb('5a3a24') * (1.25 - 1.1 * max(0, up)) if a < .42 else srgb('1f1410') if a < .50 else srgb('efe8df') * (1 - .3 * smoothstep(.7, 1.3, a))
            if math.hypot((p.x - c[0]) / r + .17, up - .2) < .085: return srgb('ffffff')   # 目に映る光
            return k * (1 - .45 * smoothstep(.16, .5, up))
        paint(o, eyeC); parts.append(o)
        o = make('lash', v, F[f'helper-{s}-eyelashes-2']); edit(o, lambda bm: None); paint(o, lambda p, n: srgb('140e0c')); parts.append(o)
        # 眉。顔の面に沿わせた、細い毛の集まり
        sg = 1 if s == 'l' else -1; vs, fs = [], []; rg = np.random.default_rng(5 if s == 'l' else 6)
        for i in range(120):
            t = i / 119; row = rg.uniform(-1, 1); w_ = (.0036 if fem else .0046) * (1 - .8 * t ** 1.8) * (.55 + .45 * min(1, t * 7)); x = J['l-eye'][0] - .020 + .045 * t + rg.uniform(-.001, .001); y = eye[1] + .0195 + .007 * math.sin(t * 2.3) - .004 * t + row * w_
            a = (1.25 - 1.5 * min(1, t * 1.5)) * (.75 if row > 0 else .45) + rg.uniform(-.2, .2) - .2 * (row > 0) ; ln = .0062 * (1 - .35 * t); dx, dy = math.cos(a) * ln, math.sin(a) * ln * .8; q = len(vs)
            for X, Y, e in ((x, y, 1), (x, y, -1), (x + dx, y + dy, 0)):
                X, Y = X - math.sin(a) * .0008 * e, Y + math.cos(a) * .0008 * e; hit = tv.ray_cast(Vector((sg * X, Y, eye[2] + .2)), Vector((0, 0, -1)))[0]; vs.append(tuple((hit or Vector((sg * X, Y, eye[2]))) + Vector((0, 0, .0011))))
            fs.append([q, q + 1, q + 2] if sg < 0 else [q + 1, q, q + 2])
            if (Vector(vs[q + 1]) - Vector(vs[q])).cross(Vector(vs[q + 2]) - Vector(vs[q])).z * (1 if sg < 0 else -1) < 0: fs[-1] = fs[-1][::-1]
        ww = np.zeros((len(vs), len(BONES))); ww[:, BI['head']] = 1
        o = make('brow', np.array(vs), fs, ww); paint(o, lambda p, n: (hairc * .92 + skin * .08) * (.95 + .4 * noise.noise(Vector(p) * 300))); parts.append(o)
    # 口の中と歯
    lips = v[:13380][lip[:13380] > .35]; mc = person.mouth = lips.mean(0); mz = lips[:, 2].max()
    def arc(name, y0, y1, half, zf, c0, n=18):
        vs, fs = [], []
        for i in range(n + 1):
            u = i / n * 2 - 1
            for y in (y0, y1): vs.append((u * half, y, zf - .020 * u * u))
            if i: q = 2 * i; fs.append([q - 2, q, q + 1, q - 1])
        ww = np.zeros((len(vs), len(BONES))); ww[:, BI['head']] = 1; o = make(name, np.array(vs), fs, ww); paint(o, lambda p, n: c0(p)); parts.append(o)
    tooth = lambda p: srgb('e9e2d4') * (1 - .35 * abs(math.sin(p.x * 420)) ** 8) * (1 - .45 * abs(p.x) / .022)
    arc('mouth', mc[1] - .030, mc[1] + .014, .027, mz - .024, lambda p: srgb('2a0d0d')); arc('teethU', mc[1] + .001, mc[1] + .010, .021, mz - .0135, tooth, 36); arc('teethL', mc[1] - .010, mc[1] - .002, .018, mz - .0155, lambda p: tooth(p) * .8, 36)
    # 髪。頭の面を持ち上げ、筋を入れる
    headY = J['neck'][1] + .03; front = eye[1] + .068; back = eye[1] - (.075 if fem else .07); zf = eye[2] + .02; zb = eye[2] - .17
    line = lambda z: back + (front - back) * (smoothstep(eye[2] - .075, eye[2] - .012, z) if fem else smoothstep(zb + .04, zf, z))
    earz = eye[2] - .085
    o = make('hair', v, [f for f in bodyF if C(f)[1] > back - .01 and C(f)[1] > headY])
    def f(bm):
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True)
        drop(bm, lambda c: c.y < line(c.z) or (fem and c.y < eye[1] - .03 and c.z > earz - .05) or (abs(c.x) > .068 and c.y < eye[1] + (.006 if fem else .034) and c.z > earz - (.026 if fem else .035)))
        smooth(bm, 4)
        for _ in range(5): bmesh.ops.smooth_vert(bm, verts=[q for q in bm.verts if q.is_boundary], factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        c0 = Vector((0, eye[1] + .03, eye[2] - .085))
        def h(c):
            d = c - c0; a = math.atan2(d.x, d.y if not fem else -d.z + .12)
            edge = float(smoothstep(0, .025, c.y - line(c.z))); vol = (.010 if fem else .014 + .020 * float(smoothstep(.03, .1, d.y)))
            return .002 + edge * (vol + (.0022 if fem else .007) * noise.noise(Vector((a * 26, d.z * 14, d.y * (3 if fem else 22)))))
        inflate(bm, h)
    edit(o, f)
    streak = lambda p: 1 + .55 * noise.noise(Vector((p.x * 160, p.y * 25, p.z * 25))) + .3
    paint(o, lambda p, n: hairc * streak(p)); decimate(o, .6); parts.append(o)
    # 額の帯／バイザー：頭の輪郭に光線を当てて輪を作る
    hb = BVHTree.FromPolygons([tuple(x) for x in v[:13380]], bodyF); cx = Vector((0, 0, eye[2] - .085)); N = 40; vs, fs = [], []
    for i in range(N):
        a = i / N * 2 * math.pi; d = Vector((math.sin(a), 0, math.cos(a))); tilt = .012 * math.cos(a)
        for y0, off in ((.050, .012), (.055, .017), (.078, .016), (.082, .010)):
            y = eye[1] + y0 + tilt + (0 if fem else .004); hit = hb.ray_cast(Vector((0, y, cx.z)) + d * .3, -d)[0]
            rr = ((hit - Vector((0, y, cx.z))).length if hit else .08) + off + (.008 if fem else .015); vs.append(tuple(Vector((0, y, cx.z)) + d * rr))
    for i in range(N):
        for k in range(3): a, b = i * 4 + k, ((i + 1) % N) * 4 + k; fs.append([a, b, b + 1, a + 1])
    if fem:  # つば
        base = len(vs); n = 17
        for j in range(5):
            for i in range(n):
                a = -1.25 + 2.5 * i / (n - 1); d = Vector((math.sin(a), 0, math.cos(a))); p0 = Vector(vs[((round(a / (2 * math.pi) * N)) % N) * 4]); u = j / 4
                L = .072 * math.sqrt(max(0, 1 - (a / 1.3) ** 2)); q = p0 + Vector((d.x * .35, 0, 1)).normalized() * L * u; q.y -= .010 * u + .9 * (q.x ** 2) * 1.6 * u; vs.append(tuple(q))
        for j in range(4):
            for i in range(n - 1): q = base + j * n + i; fs.append([q, q + 1, q + n + 1, q + n]); fs.append([q + n, q + n + 1, q + 1, q])
    ww = np.zeros((len(vs), len(BONES))); ww[:, BI['head']] = 1
    if fem:  # 裏の面は頂点を分ける
        half = [x for k, x in enumerate(fs) if k >= N * 3 and (k - N * 3) % 2]; keep = [x for k, x in enumerate(fs) if not (k >= N * 3 and (k - N * 3) % 2)]
        o2 = make('brim2', np.array(vs) - [0, .003, 0], half, ww); paint(o2, lambda p, n: srgb('e8e6df')); parts.append(o2); fs = keep
    o = make('band', np.array(vs), fs, ww); paint(o, lambda p, n: srgb('f7f5ef') if fem else srgb('e9e7e0')); parts.append(o)
    J['tail'] = np.array([0, eye[1] + .062, eye[2] - .185])
    if fem:  # 後ろで束ねた髪
        pts = [(0, .0, .03, .016), (0, .006, -.012, .021), (0, -.008, -.045, .031), (0, -.05, -.066, .036), (0, -.105, -.068, .035), (0, -.16, -.060, .028), (0, -.205, -.050, .017), (0, -.235, -.043, .004)]
        vs, fs, n = [], [], 16
        for k, (x, y, z, r) in enumerate(pts):
            for i in range(n):
                a = i / n * 2 * math.pi; rr = r * (1 + .10 * math.sin(a * 5 + k * .5)); up = 1 if k > 2 else .3
                vs.append((J['tail'][0] + x + math.cos(a) * rr, J['tail'][1] + y + math.sin(a) * rr * (1 - up), J['tail'][2] + z + math.sin(a) * rr * up))
            if k:
                for i in range(n): a, b = (k - 1) * n + i, (k - 1) * n + (i + 1) % n; fs.append([a, b, b + n, a + n])
        ww = np.zeros((len(vs), len(BONES))); ww[:, BI['tail']] = 1
        o = make('tail', np.array(vs), fs, ww); edit(o, lambda bm: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)); paint(o, lambda p, n: hairc * streak(p)); parts.append(o)
    for o in parts:
        for p in o.data.polygons: p.use_smooth = True
    # くぼみの暗さを色に焼き込む
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 24
    if not sc.world: sc.world = bpy.data.worlds.new('w')
    sc.world.light_settings.distance = .22
    bpy.ops.object.select_all(action='DESELECT')
    mat = bpy.data.materials.new('m'); mat.use_nodes = True
    for o in parts:
        o.data.materials.clear(); o.data.materials.append(mat); a = o.data.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = a; o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    for o in parts:  # 眉の影を肌に焼き付けない
        if o.name.startswith('brow'):
            o.select_set(False); o.hide_render = True
            for x in o.data.color_attributes['AO'].data: x.color = (.95, .95, .95, 1)
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    for o in parts: o.hide_render = False
    export(kind, parts, J, base0, tv); return parts, J

def face_moves(parts, v, tv):
    """表情ごとの頂点の動き。間引いた後の顔へ、元の面の動きを写す"""
    from mathutils.kdtree import KDTree
    D = {k: sum(w * target(U + t) for t, w in m.items()) * body.scale for k, m in FACES.items()}
    # 口を結ぶ：くちびるを上下から寄せ、内側へ巻き込む
    m0 = person.mouth; q = v - m0; w = np.exp(-(q[:, 0] / .031) ** 4 - (np.abs(q[:, 1]) / .016) ** 3) * (q[:, 2] > -.035); D['press'] = D['press'] + np.stack([q[:, 0] * .07 * w, -q[:, 1] * .62 * w, -.0042 * w], 1)
    kd = KDTree(len(v)); [kd.insert(Vector(p), i) for i, p in enumerate(v)]; kd.balance(); out = []
    c = {s: v[np.unique(np.concatenate(F[f'helper-{s}-eye']))].mean(0) for s in 'lr'}
    e0 = (c['l'] + c['r']) / 2; near_ = v[:13380]; chin = np.nonzero((np.abs(near_[:, 0]) < .012) & (near_[:, 1] < e0[1] - .088) & (near_[:, 1] > e0[1] - .105) & (near_[:, 2] > e0[2] - .02))[0]; jaw = near_[chin].mean(0) + [0, .03, 0]
    for o in parts:
        n = o.name.split('.')[0]; d = np.zeros((len(D) + 1, len(o.data.vertices), 3))
        for i, q in enumerate(o.data.vertices):
            p = np.array(q.co)
            if n in ('skin', 'brow'):
                hit = tv.find_nearest(q.co); ids = F['body'][hit[2]]; w = 1 / (np.linalg.norm(v[ids] - np.array(hit[0]), axis=1) + 1e-4); w /= w.sum()
                for k, m in enumerate(D.values()): d[k, i] = w @ m[ids]
            elif n == 'lash':
                j = kd.find(q.co)[1]
                for k, m in enumerate(D.values()): d[k, i] = m[j]
            elif n in ('teethL', 'mouth'):  # 下の歯は、あごと一緒に動く
                if n == 'teethL' or p[1] < jaw[1]:
                    for k, m in enumerate(D.values()): d[k, i] = m[chin].mean(0)
            elif n == 'eye':  # 横目
                e = c['l' if p[0] > 0 else 'r']; a = .42; r = p - e; d[-1, i] = np.array([r[0] * math.cos(a) + r[2] * math.sin(a), r[1], -r[0] * math.sin(a) + r[2] * math.cos(a)]) - r
        out.append(d)
    return list(D) + ['side'], np.concatenate(out, 1)

def export(kind, parts, J, v0=None, tv=None):
    ZONE = {'skin': 255, 'eye': 254, 'mouth': 250, 'teethU': 252, 'teethL': 252, 'hair': 40, 'brow': 40, 'top': 80, 'shorts': 120, 'skirt': 120, 'band': 160, 'brim2': 160, 'tail': 200}
    P, N_, C_, SI, SW, I, base = [], [], [], [], [], [], 0
    for o in parts:
        me = o.data; me.calc_loop_triangles(); n = len(me.vertices)
        for v in me.vertices:
            P.append(v.co[:]); N_.append(v.normal[:])
            g = sorted(((x.weight, x.group) for x in v.groups), reverse=True)[:4]; s = sum(a for a, _ in g) or 1; g += [(0, 0)] * (4 - len(g)); w = [round(a / s * 255) for a, _ in g]; w[0] += 255 - sum(w)
            SI.append([b for _, b in g]); SW.append(w)
        col, ao = me.color_attributes['Col'].data, me.color_attributes['AO'].data
        for i in range(n):
            a = min(1, ao[i].color[0] * 1.08); a = .34 + .66 * a if o.name.split('.')[0] not in ('eye', 'brim2', 'band') else .75 + .25 * a
            if o.name.split('.')[0] == 'skin':  # まぶたと口もとは、閉じた時に黒ずむので、影を焼き込みすぎない
                e = min(np.linalg.norm((np.array(me.vertices[i].co) - J[k]) * [1, 1.5, 1]) for k in ('l-eye', 'r-eye')); a = max(a, .93 * float(smoothstep(.030, .020, e)))
            if o.name.split('.')[0] in ('brow', 'mouth', 'teethU', 'teethL'): a = .95
            C_.append([min(1, c * a ** .6) for c in col[i].color[:3]] + [ZONE.get(o.name.split('.')[0], 0) / 255])   # 4つ目は部位の印。相手ごとの色替えに使う
        I += [base + i for t in me.loop_triangles for i in t.vertices]; base += n
    P = np.array(P); lo, hi = P.min(0), P.max(0)
    N_ = np.nan_to_num(np.array(N_))
    q = np.round((P - lo) / (hi - lo) * 65535).astype('<u2')
    jn = {'pelvis': 'pelvis', 'spine1': 'spine-4', 'spine2': 'spine-3', 'spine3': 'spine-2', 'neck': 'neck', 'head': 'head', 'tail': 'tail'}
    for S in 'LR':
        s = S.lower(); jn.update({'cla' + S: s + '-clavicle', 'ua' + S: s + '-shoulder', 'fa' + S: s + '-elbow', 'ha' + S: s + '-hand', 'th' + S: s + '-upper-leg', 'ca' + S: s + '-knee', 'ft' + S: s + '-ankle'})
    head = {'v': base, 'i': len(I), 'lo': lo.round(5).tolist(), 'hi': hi.round(5).tolist(), 'bones': BONES, 'joints': [np.round(J[jn[b]], 4).tolist() for b in BONES], 'grip': {S: np.round((J[f'{S.lower()}-finger-3-1'] * .62 + J[f'{S.lower()}-hand'] * .38), 4).tolist() for S in 'LR'}}
    extra = []; head['base'] = {k: [round(float(x), 3) for x in c] for k, c in person.base.items()}
    if v0 is not None:
        names, d = face_moves(parts, v0, tv); ids = np.nonzero(np.abs(d).max((0, 2)) > 5e-5)[0]; d = d[:, ids]; sc_ = float(np.abs(d).max())
        head['faces'] = names; head['fn'] = len(ids); head['fs'] = sc_; extra = [ids.astype('<u2'), np.round(d / sc_ * 32767).astype('<i2')]; print('face', len(ids), {k: round(float(np.abs(x).max() * 1000), 1) for k, x in zip(names, d)}, 'mm')
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4)
    n8 = np.zeros((base, 4), 'i1'); n8[:, :3] = np.round(N_ * 127)
    with open(f'{OUT}/{kind}.bin', 'wb') as f:
        f.write(struct.pack('<I', len(h)) + h)
        for a in (q, n8, np.round(np.array(C_) * 255).astype('u1'), np.array(SI, 'u1'), np.array(SW, 'u1'), np.array(I, '<u2'), *extra): f.write(a.tobytes())
    print(kind, base, 'verts', len(I) // 3, 'tris', os.path.getsize(f'{OUT}/{kind}.bin') // 1024, 'KB')

def preview(path, parts, J):
    sc = bpy.context.scene; m = bpy.data.materials.new('p'); m.use_nodes = True; nt = m.node_tree; a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'
    g = nt.nodes.new('ShaderNodeGamma'); g.inputs[1].default_value = 2.2; nt.links.new(a.outputs[0], g.inputs[0]); b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); nt.links.new(g.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .6
    for o in parts: o.data.materials.clear(); o.data.materials.append(m)
    w = sc.world; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.5, .6, .75, 1); bg.inputs[1].default_value = .8
    l = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); l.data.energy = 3.5; l.data.angle = .02; sc.collection.objects.link(l); l.rotation_euler = Vector((.5, -.9, -.8)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.resolution_x, sc.render.resolution_y = 380, 700; sc.cycles.samples = 24; sc.view_settings.view_transform = 'AgX'
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    from mathutils import Matrix
    def shot(name, pos, look, lens):
        f = (Vector(pos) - Vector(look)).normalized(); x = Vector((0, 1, 0)).cross(f).normalized(); y = f.cross(x); cam.matrix_world = Matrix.Translation(pos) @ Matrix((x, y, f)).transposed().to_4x4(); cam.data.lens = lens; sc.render.filepath = f'{path}_{name}.png'; bpy.ops.render.render(write_still=True)
    e = (J['l-eye'] + J['r-eye']) / 2
    shot('front', (1.2, 1.2, 4), (0, .92, 0), 65); shot('back', (-1.2, 1.3, -4), (0, .92, 0), 65); shot('face', (.25, e[1] + .02, e[2] + .8), (0, e[1] - .02, e[2] - .06), 65)

for k in (sys.argv[4].split(',') if len(sys.argv) > 4 else ['server', 'player']):
    p, J = person(k)
    if len(sys.argv) > 3: preview(f'{sys.argv[3]}/{k}', p, J)
