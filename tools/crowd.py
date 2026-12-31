"""客席の画像を作る。実行：python tools/crowd.py <MPFBのdataフォルダ> <出力png>。people.py の人体を座らせて並べる"""
import sys, math, random
import numpy as np
dst = sys.argv[2]; sys.argv = ['people', sys.argv[1], '/tmp', '/tmp', '']
src = open(__file__.replace('crowd.py', 'people.py')).read().split("for k in (sys.argv[4]")[0]; exec(src)
from mathutils import Matrix
random.seed(4); np.random.seed(4)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
def rx(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def rz(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def ax(a, t): a = a / np.linalg.norm(a); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); return np.eye(3) + math.sin(t) * K + (1 - math.cos(t)) * K @ K
meshes = []
for g, race, musc, hair in [('female', {'caucasian': 1}, {'average': 1}, 1), ('male', {'caucasian': 1}, {'average': 1}, 0), ('female', {'asian': 1}, {'average': 1}, 1), ('male', {'african': 1}, {'max': .4, 'average': .6}, 0), ('male', {'asian': 1}, {'average': 1}, 0), ('female', {'african': 1}, {'average': 1}, 1)]:
    v, J = body(g, race, musc, 1.68 if g == 'female' else 1.78)
    for pose in range(2):
        M = {b: np.eye(4) for b in BONES}
        def turn(bones, p, R):
            T = np.eye(4); T[:3, :3] = R; T[:3, 3] = p - R @ p
            for b in bones: M[b] = M[b] @ T
        for S, sg in (('L', 1), ('R', -1)):
            s = S.lower(); turn(['th' + S, 'ca' + S, 'ft' + S], J[s + '-upper-leg'], rx(-1.45)); turn(['ca' + S, 'ft' + S], J[s + '-knee'], rx(1.5))
            turn(['ua' + S, 'fa' + S, 'ha' + S], J[s + '-shoulder'], rx(-.35 if pose == 0 else -.5) @ rz(-sg * .62)); turn(['fa' + S, 'ha' + S], J[s + '-elbow'], ax(np.array([-.7, -sg * .7, -sg * .45]), 1.15 if pose == 0 else 1.75))
        turn(['head'], J['head'], rx(.10)); 
        A = np.stack([M[b] for b in BONES]); vh = np.c_[v, np.ones(len(v))]; p = np.einsum('ij,jkl,il->ik', W, A, vh)[:, :3]
        eye = J['l-eye'][1]; hip = J['l-upper-leg'][1]; nk = J['neck']
        fs = F['body'] + F['helper-l-eye'] + F['helper-r-eye']; mask = np.zeros((len(v), 3))
        r = np.hypot(v[:, 0], v[:, 2] - J['l-eye'][2] + .085); hl = np.where(v[:, 2] > J['l-eye'][2] - .02, eye + .062, eye - (.12 if hair else .05) + np.clip((v[:, 2] - J['l-eye'][2] + .1) * 1.4, 0, .2))
        isH = (v[:, 1] > hl) & (v[:, 1] > nk[1] + (-.01 if hair else .03)) & (np.abs(v[:, 0]) < .12); armD = np.abs(v[:, 0])
        shirt = (v[:, 1] < nk[1] - .03) & (v[:, 1] > hip - .02) & ((armD < J['l-elbow'][0] - .03) | (v[:, 1] > J['l-elbow'][1] + .05)); pants = (v[:, 1] <= hip + .0) & (armD < .36) & (v[:, 1] > -.05)
        mask[isH, 0] = 1; mask[shirt, 1] = 1; mask[pants & ~shirt, 2] = 1
        me0 = make('c', p, fs); n = np.zeros((len(me0.data.vertices), 3)); me0.data.vertices.foreach_get('normal', n.reshape(-1)) if False else None
        ids = np.unique(np.concatenate([np.array(f) for f in fs])); a = me0.data.color_attributes.new('M', 'FLOAT_COLOR', 'POINT')
        nn = np.array([x.normal[:] for x in me0.data.vertices]); mm = mask[ids]
        for i, x in enumerate(me0.data.vertices):
            a.data[i].color = (*mm[i], 1); x.co += Vector(nn[i]) * float(mm[i, 0] * (.022 if hair else .013) + mm[i, 1] * .012 + mm[i, 2] * .008)
        me0.vertex_groups.clear(); decimate(me0, .22)
        for q in me0.data.polygons: q.use_smooth = True
        me0.data.transform(Matrix.Translation((0, -hip + .0, 0))); meshes.append((me0.data, race)); bpy.data.objects.remove(me0)

def material(name, col, rough=.8):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*[c ** 2.2 for c in col], 1); b.inputs['Roughness'].default_value = rough; return m
shirts = ['e2e0da', 'e2e0da', 'd8d4ca', 'd9dde0', 'c9ccd0', '343f50', '262b34', '8798a8', '94534a', 'b8a070', '6f7f72', 'b59a8c', '84888e', '587085', 'd0bfae', '806068', 'bfc6bb', '3a3a3e']
skins = {'caucasian': ['dcae90', 'cf9c7c', 'e2b89c'], 'asian': ['d8aa82', 'caa07a'], 'african': ['7a4e36', '5c3a28', '946246']}; hairs = ['1c1512', '2a1c15', '4a3222', '7a5a38', '8f8a84', '15110f']
def person_mat():
    m = bpy.data.materials.new('p'); m.use_nodes = True; nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); at_ = nt.nodes.new('ShaderNodeVertexColor'); at_.layer_name = 'M'; sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(at_.outputs[0], sp.inputs[0]); prev = None
    race = random.choice(list(skins)); c = [random.choice(skins[race]), random.choice(hairs), random.choice(shirts), random.choice(['2b3444', '3a3f47', 'b8ab94', '6a6f78', '22262e', 'd8d2c4'])]
    prev = nt.nodes.new('ShaderNodeRGB'); prev.outputs[0].default_value = (*[x ** 2.2 for x in srgb(c[0])], 1); out = prev.outputs[0]
    for k in range(3):
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; nt.links.new(sp.outputs[k], mx.inputs[0]); nt.links.new(out, mx.inputs[6]); mx.inputs[7].default_value = (*[x ** 2.2 for x in srgb(c[k + 1])], 1); out = mx.outputs[2]
    nt.links.new(out, b.inputs['Base Color']); b.inputs['Roughness'].default_value = .75; return m, race
mats = [person_mat() for _ in range(90)]
sc = bpy.context.scene; ROWS, RISE, RUN, PITCH, WID = 12, .44, .82, .56, 17.92
def box(c, s, m):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c); o = bpy.context.object; o.scale = s; o.data.materials.append(m); return o
conc, seat = material('c', srgb('a7a49c')), material('s', srgb('2f6a70'), .5)
for r_ in range(ROWS):
    y, z = r_ * RISE, -r_ * RUN; box((0, y - .5, z), (WID + 6, 1, RUN), conc)
    n = round(WID / PITCH)
    for i in range(n):
        x = -WID / 2 + (i + .5) * PITCH
        aisle = i in (10, 26)
        for wrap in ([0] + ([WID] if i < 2 else []) + ([-WID] if i > n - 3 else [])):
            if aisle: continue
            box((x + wrap, y + .40, z - .05), (.46, .05, .42), seat); box((x + wrap, y + .64, z - .28), (.46, .42, .05), seat)
        if aisle or random.random() < .07: continue
        mt, race = random.choice(mats); me = random.choice([m for m in meshes if race in m[1]])[0]
        key = me.name + mt.name; me2 = bpy.data.meshes.get(key) or me.copy(); me2.name = key; me2.materials.clear(); me2.materials.append(mt)
        k = random.uniform(.94, 1.05); dx, rot, lean = random.uniform(-.04, .04), random.uniform(-.3, .3), random.uniform(-.08, .1)
        for wrap in ([0] + ([WID] if i < 2 else []) + ([-WID] if i > n - 3 else [])):
            o = bpy.data.objects.new('q', me2); sc.collection.objects.link(o); o.matrix_world = Matrix.Translation((x + wrap + dx, y + .50, z - .06)) @ Matrix.Rotation(rot, 4, 'Y') @ Matrix.Rotation(lean, 4, 'X') @ Matrix.Scale(k, 4)
# 光はコートと同じ向き
w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.55, .66, .82, 1); bg.inputs[1].default_value = .9
l = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); l.data.energy = 3.2; l.data.angle = .03; l.data.color = (1, .9, .76); sc.collection.objects.link(l); l.rotation_euler = Vector((.45, -.62, -.62)).to_track_quat('-Z', 'Y').to_euler()
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = WID
H = ROWS * RISE + 1.25; cam.matrix_world = Matrix.Translation((0, H / 2 - .02, 20)); cam.data.clip_end = 60
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 40; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3
sc.render.resolution_x = 2048; sc.render.resolution_y = round(2048 * H / WID); sc.view_settings.view_transform = 'Standard'; sc.view_settings.exposure = -.35
sc.render.filepath = dst; bpy.ops.render.render(write_still=True); print('OK', H, sc.render.resolution_y)
