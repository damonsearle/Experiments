"""Rebuild Jerry's face from the Revision 6 character in Blender 5.2.

blender -b Jerry_Character_Rev6.blend -P face_revision7.py -- preview
blender -b Jerry_Character_Rev6.blend -P face_revision7.py -- publish
Coordinates in the surface definitions are (right, forward, up).
"""
import math
import sys
import json
import struct
from mathutils.bvhtree import BVHTree
from pathlib import Path
import bpy
import bmesh
import numpy as np
from math import sin, cos, pi, sqrt, exp, atan2
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
scene = bpy.context.scene
objects = bpy.data.objects
rig = objects['Jerry_Rig']
mats = bpy.data.materials
assert Path(bpy.data.filepath).name == 'Jerry_Character_Rev6.blend'
scene.frame_set(1)


def trim(name, remove):
    mesh = objects['Jerry_' + name].data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if remove(v)], context='VERTS')
    bm.to_mesh(mesh)
    bm.free()


# Keep the connected body and neck. The inset cranium supports the new face.
trim('Skin', lambda v: 15723 <= v.index < 18394)
trim('Pupils_and_badge_lettering', lambda v: v.co.z > 1.35)
trim('Badge_hardware', lambda v: v.co.z > 1.35)
for v in objects['Jerry_Skin'].data.vertices:
    t = min(1, max(0, (v.co.z-1.28)/.14))
    v.co.x *= 1-.18*t
    v.co.y *= 1-.12*t

for obj in list(scene.objects):
    if obj.name.startswith(('Jerry_Beak_and_jaw', 'Jerry_Nostril_', 'Jerry_Mouth',
                            'Jerry_Tongue', 'Jerry_Eye', 'Jerry_Rounded_frames',
                            'Jerry_Broad_bridge', 'Jerry_Frame_pin', 'Jerry_Temple_band')):
        objects.remove(obj, do_unlink=True)


def material(name, rgb, rough, spec=.5):
    m = mats.new(name)
    m.diffuse_color = (*rgb, 1)
    bs = m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (*rgb, 1)
    bs.inputs['Roughness'].default_value = rough
    bs.inputs['Specular IOR Level'].default_value = spec
    return m


def scales():
    # Periodic irregular cells, with a darker, raised spot in a subset of them.
    size, count = 768, 24
    rng = np.random.default_rng(17)
    seeds = rng.random((count, count, 5))
    y, x = np.mgrid[:size, :size].astype(np.float32)*count/size
    first = np.full_like(x, 10)
    second = first.copy()
    shade = np.zeros_like(x)
    radius = shade.copy()
    for j in range(-2, 3):
        for i in range(-2, 3):
            a, b = x.astype(int)+i, y.astype(int)+j
            r = seeds[a % count, b % count]
            dx = x-a-.1-.8*r[..., 0]
            dy = y-b-.1-.8*r[..., 1]
            dist = np.hypot(dx, dy)
            hit = dist < first
            second = np.where(hit, first, np.minimum(dist, second))
            first = np.minimum(dist, first)
            shade[hit] = r[..., 2][hit]
            radius[hit] = (.056+.325*r[..., 3][hit]**1.78)
    gap = second-first
    edge = np.exp(-(gap/.042)**2)
    spot_r = first / np.maximum(.075, np.minimum(radius, .465*(first+second)))
    spot = np.clip((1-spot_r)*12, 0, 1)
    grain = rng.normal(0, 1, x.shape)
    value = 1 + .10*(shade-.5) - .14*edge + grain*.016
    value -= spot*(.46+.38*shade)
    height = -.33*edge + .35*np.minimum(1,gap) + np.maximum(0, 1-spot_r**2)*.72 + .035*grain
    dy, dx = np.gradient(height)
    normal = np.stack((-dx, -dy, np.ones_like(x)*.39), axis=-1)
    normal /= np.linalg.norm(normal, axis=-1)[..., None]
    m = material('Jerry | honey scales', (.72,.338,.069), .37)
    nt = m.node_tree
    bs = nt.nodes.get('Principled BSDF')
    for name, pixels, is_normal in [
            ('Honey flecks', value[..., None] * [.615, .247, .036], False),
            ('Pebble relief', .5 + .5*normal, True)]:
        im = bpy.data.images.new(name, size, size, alpha=False)
        if is_normal:
            im.colorspace_settings.name = 'Non-Color'
        else:
            pixels = np.where(pixels < .0031308, 12.92*pixels, 1.055*pixels**(1/2.4)-.055)
        rgba = np.concatenate([pixels, np.ones((size, size, 1))], axis=2)
        im.pixels.foreach_set(rgba.astype('f').ravel())
        im.pack()
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = im
        tex.location = (-720, 320 if not is_normal else -40)
        if is_normal:
            n = nt.nodes.new('ShaderNodeNormalMap')
            n.location = (-390, -40)
            n.inputs['Strength'].default_value = .83
            nt.links.new(tex.outputs[0], n.inputs['Color'])
            nt.links.new(n.outputs[0], bs.inputs['Normal'])
        else:
            nt.links.new(tex.outputs[0], bs.inputs['Base Color'])
    return m


gold = scales()
lip = material('Jerry | rolled edges', (.683,.295,.055), .38)
crease = material('Jerry | ochre fold', (.35,.122,.021), .56)
dark = material('Jerry | deep palate', (.021,.002,.001), .83, .15)
gum = material('Jerry | inner lip', (.135,.024,.009), .49)
tongue = material('Jerry | coral tongue', (.435,.068,.039), .39)
red = material('Jerry | lacquer frames', (.418,.029,.005), .245)
metal = mats['Badge hardware | antique nickel']
ivory = mats['Eyes | ivory']
ink = material('Jerry | limbal ring', (.009,.003,.001), .29, .23)
pupil = material('Jerry | pupils', (.002,.001,.0006), .19, .21)
iris = material('Jerry | chestnut iris', (1,1,1), .32, .18)
colors = iris.node_tree.nodes.new('ShaderNodeVertexColor')
colors.layer_name = 'Iris'
colors.location = (-430, 250)
iris.node_tree.links.new(colors.outputs[0], iris.node_tree.nodes['Principled BSDF'].inputs[0])
glint = mats['Eye catchlights']


def spline(points, t):
    i = min(len(points)-2, max(0, int(t)))
    u = t-i
    p, a, b, q = [Vector(points[max(0, min(k, len(points)-1))]) for k in range(i-1, i+3)]
    return a + .5*u*((b-p)+u*((2*p-5*a+4*b-q)+u*(3*(a-b)+q-p)))


def mesh(name, verts, faces, materials, bone='head', uv=None, indices=None, tint=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata([(x,-d,z) for x,d,z in verts], [], faces)
    for m in materials:
        data.materials.append(m)
    if uv:
        layer = data.uv_layers.new(name='Surface')
        for f, coords in zip(data.polygons, uv):
            for index, pair in zip(f.loop_indices, coords):
                layer.data[index].uv = pair
    for f in data.polygons:
        f.use_smooth = True
        if indices:
            f.material_index = indices[f.index]
    if tint:
        attr = data.color_attributes.new(name='Iris', type='FLOAT_COLOR', domain='POINT')
        for c, rgb in zip(attr.data, tint):
            c.color = (*rgb, 1)
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context="VERTS")
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(data)
    bm.free()
    obj = objects.new('Jerry_'+name, data)
    scene.collection.objects.link(obj)
    obj.parent = rig
    if isinstance(bone, str):
        obj.vertex_groups.new(name=bone).add(list(range(len(verts))), 1, 'REPLACE')
    else:
        j = obj.vertex_groups.new(name='jaw')
        h = obj.vertex_groups.new(name='head')
        for i, weight in enumerate(bone):
            j.add([i], weight, 'REPLACE')
            h.add([i], 1-weight, 'REPLACE')
    obj.modifiers.new('Jerry rig', 'ARMATURE').object = rig
    return obj


def loft(name, rings, materials, bone='head', tile=.49, zone=None, tint=None, caps=True):
    # Closed rings with arc-length UVs. Keep the side seam off the face.
    n = len(rings[0])
    verts = [v for row in rings for v in row]
    faces, uv, indices = [], [], []
    v = np.array(rings)
    widths = np.linalg.norm(np.roll(v,-1,axis=1)-v,axis=2)
    u = np.pad(np.cumsum(widths,axis=1), ((0,0),(1,0)))
    u = (u-u[:,n//2,None])/tile
    heights = np.linalg.norm(np.diff(v,axis=0),axis=2)
    h = np.pad(np.cumsum(heights.mean(axis=1)), (1,0))/tile
    for j in range(len(rings)-1):
        for i in range(n):
            a, b = n*j+i, n*j+(i+1)%n
            faces.append((a,b,b+n,a+n))
            uv.append([(u[y,x], h[y]) for x,y in [(i,j),(i+1,j),(i+1,j+1),(i,j+1)]])
            indices.append(zone(j,i) if zone else 0)
    if caps:
        faces.extend([tuple(reversed(range(n))),tuple(range(len(verts)-n,len(verts)))])
        indices.extend([indices[0],indices[-1]])
    return mesh(name, verts, faces, materials, bone, uv if gold in materials else None, indices, tint)


def oval(name, center, radii, mat, bone='head', n=32, steps=16, deform=None, tile=.49):
    rings = []
    for j in range(steps+1):
        a = (j/steps-.5)*(pi-.03)
        ring = []
        for i in range(n):
            t = 2*pi*i/n-pi
            x,d,z = (r*k for r,k in zip(radii,(sin(t)*cos(a),cos(t)*cos(a),sin(a))))
            if deform:
                x,d,z = deform(x,d,z)
            ring.append(Vector(center)+Vector((x,d,z)))
        rings.append(ring)
    return loft(name, rings, [mat], bone, tile)


def tube(name, path, mat, bone='head', sides=10, closed=False, flat=1, box=False):
    # Sweep an oval or rounded rectangular section along a 3D path.
    rings = []
    for i, (x,d,z,r) in enumerate(path):
        a = Vector(path[i-1 if i or closed else 0][:3])
        b = Vector(path[(i+1)%len(path) if closed else min(i+1,len(path)-1)][:3])
        axis = (b-a).normalized()
        right = axis.cross(Vector((0,1,0))).normalized()
        depth = right.cross(axis)
        def shape(k):
            return math.copysign(abs(k)**.48,k) if box else k
        rings.append([Vector((x,d,z)) + r*shape(cos(2*pi*k/sides))*right +
                      flat*r*shape(sin(2*pi*k/sides))*depth for k in range(sides)])
    if not closed:
        return loft(name, rings, [mat], bone, .54)
    faces = []
    for j in range(len(path)):
        for i in range(sides):
            a, b = j*sides+i,j*sides+(i+1)%sides
            faces.append((a,b,(b+sides)%(sides*len(path)),(a+sides)%(sides*len(path))))
    return mesh(name,[v for row in rings for v in row],faces,[mat],bone)


# The skull widens below the eyes. The cheek pads roll back into the temples.
rings = []
skull = [(1.222,.171,.103,.148),(1.275,.30,.19,.211),(1.35,.381,.234,.277),
         (1.435,.420,.277,.295),(1.51,.427,.296,.305),(1.63,.402,.300,.303),
         (1.735,.373,.295,.281),(1.815,.323,.268,.250),(1.866,.283,.222,.218),
         (1.91,.190,.15,.16),(1.937,.025,.025,.025)]
for j in range(41):
    z,w,front,back = spline(skull,j/4)
    ring = []
    for i in range(96):
        t = (i/48-1)*pi
        d = cos(t)*(front if cos(t)>0 else back)
        d += .062*exp(-((abs(t)-.77)/.47)**2-((z-1.475)/.14)**2)
        d += .063*exp(-(t/.81)**2-((z-1.74)/.10)**2)
        ring.append((w*sin(t),d,z))
    rings.append(ring)
loft('Cranium',rings,[gold],tile=.65)

for side, label in [(-1,'R'),(1,'L')]:
    def cheek(x,d,z):
        return x,d-side*x*.42,z+side*x*.22
    oval('Cheek.'+label,(side*.262,.237,1.463),(.152,.153,.118),gold,
         n=48,steps=24,deform=cheek,tile=.56)
    oval('Orbit.'+label,(side*.213,.247,1.630),(.166,.137,.166),gold,
         n=40,steps=22,deform=lambda x,d,z:(x,d-side*x*.49,z),tile=.56)

    brow = [(.088,.336,1.705,.014),(.111,.352,1.751,.040),
            (.161,.346,1.785,.048),(.223,.316,1.793,.047),
            (.284,.272,1.778,.042),(.333,.220,1.742,.031),(.349,.178,1.698,.006)]
    tube('Brow.'+label,[(x*side,d,z,r) for x,d,z,r in
                       (spline(brow,i/5) for i in range(31))],gold,sides=18,flat=1.25)

    # Set the irises into spherical whites. The gaze converges just inside
    # the lens centres, with a small downward offset from the equator.
    bone = 'eye.'+label
    center = Vector((side*.218,.341,1.622))
    radius = .102
    oval('Eyes.'+label,center,(radius,)*3,ivory,bone,48,24)
    axis = Vector((-side*.118,1,-.099)).normalized()
    across = axis.cross(Vector((0,0,1))).normalized()
    up = across.cross(axis)
    def cornea(x,z,bias=.001):
        return center + (sqrt(radius**2-x*x-z*z)+bias)*axis+x*across+z*up
    rings, tint = [], []
    for k,r in enumerate([.0004,.022,.032,.033,.037,.046,.050,.052,.054]):
        ring = []
        for i in range(96):
            t = 2*pi*i/96
            ring.append(cornea(r*cos(t),r*sin(t),.0016))
            value = (.67-.43*sin(t))*(1+.19*sin(i*35)+.1*cos(i*18+k))
            value *= [0,0,.18,.36,.8,1,.55,.1,0][k]
            tint.append((.242*value,.084*value,.013*value))
        rings.append(ring)
    loft('Iris.'+label,rings,[pupil,iris,ink],bone,
         zone=lambda j,i: 0 if j<2 else 1 if j<7 else 2,tint=tint)
    oval('Catchlight.'+label,cornea(.023,.028,.003),(.011,.006,.011),glint,bone,20,10)
    # Carry the lids around the exposed sides of the whites.
    socket = []
    for rx,rz,d0 in [(.091,.083,.373),(.103,.097,.378),(.113,.107,.364),
                     (.123,.122,.331),(.141,.135,.281),(.151,.147,.205)]:
        ring = []
        for i in range(56):
            t = 2*pi*i/56
            x = rx*cos(t)
            d = d0-.26*x + .017*sin(t)**2
            ring.append((side*(.218+x),d,1.622+rz*sin(t)+.070*x))
        socket.append(ring)
    loft('Socket.'+label,socket,[gold],tile=.49,caps=False)
    for upper in (True,False):
        path = []
        for i in range(33):
            t = pi*i/32
            x = -.098*cos(t)
            z = (.093 if upper else -.087)*sin(t) + x*.07
            d = .374 + (.023 if upper else .035)*sin(t)-.13*x
            path.append((side*(.218+x),d,1.622+z,.010+.007*sin(t)))
        tube(('Upper_lid.' if upper else 'Lower_lid.')+label,path,lip,sides=12,flat=1.17)
        if upper:
            tube('Lash.'+label,[(x,d+.012,z-.012,.001+.003*sin(i*pi/32))
                                 for i,(x,d,z,r) in enumerate(path)],ink,sides=8)


# Each beak station describes the profile at a particular distance from
# the centre line. The last points return underneath to form the palate.
stations = [
    (0,[(.601,1.274),(.641,1.313),(.667,1.398),(.646,1.497),(.575,1.579),(.477,1.666),(.320,1.698),(.208,1.596),(.235,1.473),(.372,1.427),(.511,1.356),(.585,1.285)]),
    (.023,[(.598,1.283),(.636,1.323),(.663,1.403),(.641,1.498),(.570,1.578),(.472,1.662),(.317,1.694),(.208,1.595),(.235,1.474),(.371,1.428),(.507,1.358),(.579,1.298)]),
    (.088,[(.545,1.331),(.580,1.365),(.605,1.430),(.580,1.500),(.516,1.561),(.420,1.632),(.294,1.657),(.200,1.580),(.224,1.480),(.348,1.440),(.456,1.386),(.522,1.346)]),
    (.155,[(.448,1.371),(.492,1.405),(.512,1.449),(.489,1.498),(.438,1.540),(.357,1.573),(.269,1.584),(.191,1.555),(.220,1.477),(.302,1.435),(.375,1.402),(.424,1.383)]),
    (.215,[(.340,1.405),(.378,1.426),(.398,1.461),(.396,1.484),(.361,1.513),(.309,1.532),(.257,1.536),(.195,1.518),(.205,1.463),(.253,1.435),(.288,1.421),(.316,1.410)]),
    (.264,[(.256,1.435),(.278,1.447),(.286,1.457),(.283,1.471),(.271,1.48),(.262,1.487),(.243,1.489),(.227,1.479),(.221,1.469),(.226,1.451),(.235,1.442),(.243,1.437)])]


def profile(x,t):
    # Interpolate the forward and vertical coordinates between stations.
    x = abs(x)
    i = next((k for k in range(5) if x <= stations[k+1][0]),4)
    s = (x-stations[i][0])/(stations[i+1][0]-stations[i][0])
    j = int(t)
    def at(k):
        p = stations[k][1]
        return spline([p[(j+l)%12] for l in (-1,0,1,2)],1+t-j)
    a,b = at(i),at(i+1)
    m = (b-at(i-1))/(stations[i+1][0]-stations[i-1][0]) if i else Vector((0,0))
    n = (at(i+2)-a)/(stations[i+2][0]-stations[i][0]) if i<4 else (b-a)/.049
    h = stations[i+1][0]-stations[i][0]
    d,z = a+(b-a)*s*s*(3-2*s)+h*s*(1-s)*((1-s)*m-s*n)
    d -= .030*exp(-(x/.175)**2) + .050*exp(-((z-1.578)/.057)**2)*exp(-(x/.22)**2)
    return d-.0035*exp(-(x/.0035)**2),z


# Leave two openings in the grid. Loft their perimeters into deep elliptical
# tunnels, sharing the boundary vertices so the rims cannot pull apart.
xs = [-x for x in (.264,.245,.228,.211,.194,.177,.16,.145)] + [
    k*.007 for k in range(-19,20)] + [.145,.16,.177,.194,.211,.228,.245,.264]
xs[26:29] = [-.0035,0,.0035]
ts = [0,.18,.38,.58,.8,1,1.23,1.46,1.68]+[1.8+i*.10 for i in range(21)]+[
      3.96,4.16,4.38,4.62,4.85,5.12,5.49,5.86,6.3,6.8,7.4,8,8.5,9,9.5,10,10.5,11,11.47,11.8]
verts, faces, uv, indices = [],[],[],[]
N = len(xs)
def idx(i,j):
    return (j%len(ts))*N+i


for t in ts:
    for x in xs:
        verts.append((x,*profile(x,t)))
coords = np.array(verts).reshape(len(ts),N,3)
h = np.r_[0,np.cumsum(np.mean(np.linalg.norm(np.diff(np.vstack([coords,coords[:1]]),axis=0),axis=2),axis=1))]
widths = np.cumsum(np.linalg.norm(np.diff(coords,axis=1),axis=2),axis=1)
widths = np.pad(widths,((0,0),(1,0)))
widths -= widths[:,[27]]
for j in range(len(ts)):
    for i in range(N-1):
        if 10<=j<28 and (8<=i<21 or 33<=i<46):
            continue
        face = [idx(i,j),idx(i+1,j),idx(i+1,j+1),idx(i,j+1)]
        faces.append(face)
        uv.append([(.5+widths[y%len(ts),x]/.40,h[y]/.40) for x,y in
                   [(i,j),(i+1,j),(i+1,j+1),(i,j+1)]])
        indices.append(3 if 7.4<=ts[j]<10.5 else 0)

for side in (-1,1):
    edge = [(i,10) for i in range(33,46)]+[(46,j) for j in range(10,28)]
    edge += [(i,28) for i in range(46,33,-1)]+[(33,j) for j in range(28,10,-1)]
    last = [idx(i if side==1 else 54-i,j) for i,j in edge]
    for scale,offset,zone in [(1.10,0,0),(1,.003,1),(.88,.012,1),(.78,.014,1),
                              (.68,.008,1),(.61,-.002,1),(.55,-.021,2),(.44,-.049,3),(.16,-.068,3)]:
        ring = []
        for i,j in edge:
            a = atan2((j-19)/9,(i-39.5)/6.5)
            x = .0875+scale*(.035*cos(a)+.004*sin(a))
            t = 2.80+scale*.735*sin(a)
            d,z = profile(x,t)
            ring.append(len(verts))
            verts.append((side*(x+offset*.69),d+offset*.66,z+offset*.29))
        for k,b in enumerate(ring):
            face = (last[k-1],last[k],b,ring[k-1])
            faces.append(face)
            indices.append(zone)
            uv.append([((verts[v][0]*1.47)/.40+.5,verts[v][2]/.40) for v in face])
        last = ring
    faces.append(last)
    indices.append(3)
    uv.append([(0,0)]*len(last))
for i in (0,N-1):
    faces.append([idx(i,j) for j in range(len(ts))])
    indices.append(2)
mesh('Beak',verts,faces,[gold,lip,crease,dark],uv=uv,indices=indices)


# Lower jaw sections run from centre front, around the cheek, to the nape.
# The last rows fold inside the smile and meet the recessed lining.
jaw = [
 [(0,.264,1.195),(.09,.224,1.201),(.17,.168,1.218),(.221,.095,1.234),(.24,.025,1.245),(.18,-.085,1.255),(0,-.113,1.256)],
 [(0,.39,1.158),(.105,.349,1.166),(.205,.252,1.185),(.291,.161,1.222),(.308,.034,1.267),(.233,-.116,1.277),(0,-.175,1.277)],
 [(0,.46,1.143),(.107,.42,1.163),(.205,.322,1.201),(.302,.234,1.245),(.352,.038,1.316),(.246,-.14,1.321),(0,-.19,1.321)],
 [(0,.508,1.156),(.11,.47,1.186),(.205,.371,1.244),(.316,.263,1.295),(.388,.073,1.354),(.27,-.132,1.365),(0,-.20,1.368)],
 [(0,.528,1.18),(.11,.496,1.216),(.204,.396,1.29),(.337,.274,1.337),(.402,.090,1.395),(.266,-.139,1.403),(0,-.196,1.401)],
 [(0,.525,1.201),(.106,.496,1.244),(.198,.398,1.34),(.324,.276,1.375),(.385,.086,1.431),(.266,-.108,1.428),(0,-.174,1.424)],
 [(0,.504,1.216),(.098,.473,1.258),(.185,.388,1.36),(.289,.282,1.403),(.349,.104,1.447),(.23,-.090,1.449),(0,-.155,1.443)],
 [(0,.484,1.214),(.091,.457,1.258),(.178,.376,1.372),(.262,.283,1.429),(.304,.113,1.453),(.204,-.05,1.458),(0,-.113,1.461)],
 [(0,.466,1.199),(.084,.442,1.245),(.169,.358,1.371),(.249,.267,1.444),(.274,.117,1.445),(.192,-.036,1.445),(0,-.10,1.451)],
 [(0,.421,1.191),(.075,.399,1.228),(.150,.326,1.366),(.223,.246,1.446),(.24,.12,1.426),(.168,.015,1.433),(0,-.072,1.431)],
 [(0,.287,1.221),(.06,.278,1.244),(.115,.238,1.308),(.166,.196,1.375),(.18,.114,1.407),(.143,.016,1.403),(0,-.04,1.412)]]
rings, weights = [], []
for j in range(31):
    ring = []
    row = [spline(p,j/3) for p in zip(*jaw)]
    for i in range(-48,48):
        x,d,z = spline([Vector((-row[1].x,*row[1][1:])),*row,Vector((-row[-2].x,*row[-2][1:]))],1+abs(i)/8)
        # Pull the corner back and roll the outer edge of the lower lip.
        corner = exp(-((abs(i)/8-2.38)/.94)**2)
        roll = exp(-((j/3-5.90)/1.20)**2)
        d -= .086*corner + .031 + .008*exp(-((j/3-5.92)/1.12)**2)
        d += .028*roll*(1-exp(-(i/8)**2))
        x *= 1+.174*exp(-((j/3-6.94)/2.35)**2)*exp(-((abs(i)/8-1.48)/1.15)**2)
        z += .026*corner - .008*roll
        ring.append((x if i>=0 else -x,d,z))
        weights.append(max(.06,min(1,(d-.052)*3.5)))
    rings.append(ring)
# Relax the transition around the dimples without flattening the centre lip.
rings = np.array(rings)
strength = np.exp(-((np.abs(np.arange(-48,48))-17)/7)**2)[None,:,None]
for _ in range(7):
    mean = sum(np.roll(rings,a,axis=b) for a in [-1,1] for b in [0,1])*.25
    rings[1:-1] += .83*strength*(mean[1:-1]-rings[1:-1])
loft('Smile',rings,[gold,gum,dark],weights,.50,lambda j,i: 0 if j<23 else 1 if j<26 else 2)

rings,weights = [],[]
for j in range(10):
    t = j/9
    ring = []
    for i in range(72):
        a = (i/36-1)*pi
        x = .269*sin(a)
        z = 1.418 - (.231*cos(a)**2 if cos(a)>0 else .124*cos(a))
        d = .225 + .213*max(0,cos(a))**2 + .048*min(0,cos(a))
        ring.append((x*(1-.56*t),d*(1-t)+.09*t,z*(1-t)+1.376*t))
        weights.append(max(0,cos(a))**2*(1-t))
    rings.append(ring)
loft('Mouth_lining',rings,[dark],weights,caps=False)
oval('Throat',(0,.154,1.365),(.168,.079,.120),dark)
oval('Tongue',(0,.316,1.247),(.099,.116,.044),tongue,'jaw',48,22,
     lambda x,d,z:(x,d,z-.18*d-.010*exp(-(x/.011)**2)*max(0,z/.044)))
for side in (-1,1):
    for k in (0,1):
        oval('Gum_pearl', (side*(.055+.046*k),.411-.024*k,1.210+.023*k),
             (.013,.014,.013),crease,'jaw',16,10)

# Trace a rounded, upswept spectacle silhouette. The rims recede at the temples.
rim = [(.116,1.683,.016),(.151,1.730,.016),(.225,1.752,.015),
       (.307,1.754,.015),(.368,1.743,.018),(.393,1.723,.018),(.396,1.690,.016),
       (.391,1.648,.013),(.372,1.564,.011),(.331,1.514,.011),
       (.264,1.497,.011),(.199,1.509,.011),(.146,1.556,.011),
       (.116,1.614,.012)]
def frame_depth(x):
    return .517-.335*x-.65*(x-.24)**2
for side,label in [(-1,'R'),(1,'L')]:
    path = []
    for i in range(len(rim)*5):
        x,z,r = spline(rim[-1:]+rim+rim[:2],1+i/5)
        path.append((side*x,frame_depth(x),z,r))
    tube('Rounded_frames.'+label,path,red,sides=12,closed=True,flat=1.06,box=True)
    oval('Frame_pin.'+label,(side*.384,frame_depth(.384)+.019,1.724),(.011,.006,.011),metal,n=20,steps=10)
    # A section aligned with the x-axis keeps the temple bands upright.
    arm = [(.391,.382,1.692,.018),(.408,.331,1.688,.018),(.424,.25,1.686,.017),
           (.438,.092,1.68,.016),(.441,-.054,1.657,.017),(.422,-.137,1.615,.019),
           (.414,-.151,1.603,.012),(.410,-.156,1.598,.002)]
    rings=[]
    for i in range(36):
        x,d,z,r = spline(arm,i/5)
        rings.append([(side*(x+.69*r*math.copysign(abs(cos(t))**.54,cos(t))),d,
                       z+r*math.copysign(abs(sin(t))**.54,sin(t))) for t in np.arange(12)*pi/6])
    loft('Temple_band.'+label,rings,[red])
    oval('Hinge.'+label,(side*.418,.325,1.688),(.005,.009,.009),metal,n=16,steps=10)

tube('Broad_bridge',[(.124*t,.486-.016*t*t,1.674-.017*t*t,.017+.002*t*t)
                     for t in np.linspace(-1,1,25).tolist()],red,sides=12,box=True)
scene.frame_set(1)
bpy.context.view_layer.update()


def render(prefix, width, samples, views):
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = .29
    objects['Key softbox'].data.energy = 640
    objects['Key softbox'].data.size = 2.2
    objects['Fill softbox'].data.energy = 145
    objects['Studio floor'].hide_render = True
    nt = scene.world.node_tree
    bg = nt.nodes['Background']
    studio = nt.nodes.new('ShaderNodeBackground')
    studio.inputs[0].default_value = (1.38,1.17,1.01,1)
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(nt.nodes.new('ShaderNodeLightPath').outputs[0],mix.inputs[0])
    nt.links.new(bg.outputs[0],mix.inputs[1])
    nt.links.new(studio.outputs[0],mix.inputs[2])
    nt.links.new(mix.outputs[0],nt.nodes['World Output'].inputs[0])
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = width
    scene.render.resolution_y = int(width*1.125)
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    cam = scene.camera
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 1.32
    for label, loc in views:
        cam.location = loc
        cam.rotation_euler = (Vector((0,-.155 if label=="side" else -.06,1.59))-cam.location).to_track_quat('-Z','Y').to_euler()
        scene.render.filepath = str(ROOT/'review'/f'{prefix}_{label}.png')
        bpy.ops.render.render(write_still=True)


views = [('front',(0,-5,1.75)),('three_quarter',(-3,-5,1.85)),('side',(4.92,-.98,1.75))]


def validate(frames):
    report = {}
    glasses = [o for o in scene.objects if o.name.startswith(
        ('Jerry_Rounded_frames','Jerry_Temple_band','Jerry_Broad_bridge','Jerry_Frame_pin','Jerry_Hinge'))]
    for frame in frames:
        scene.frame_set(frame)
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        face = {o.name:BVHTree.FromObject(o,dg) for o in scene.objects
                if o.type=='MESH' and o not in glasses and o.name.startswith('Jerry_')
                and not o.hide_render and o.bound_box[6][2]>1.4}
        report[frame] = {}
        for o in glasses:
            tree = BVHTree.FromObject(o,dg)
            ev = o.evaluated_get(dg)
            collisions = {n:len(hits) for n,b in face.items() if (hits:=tree.overlap(b))}
            nearest = min((b.find_nearest(v.co)[3], n) for n,b in face.items() for v in ev.data.vertices)
            report[frame][o.name] = dict(collisions=collisions, clearance=round(nearest[0],6), nearest=nearest[1])
            if collisions or frame == 1:
                print(frame,o.name,collisions,nearest,flush=True)
    scene.frame_set(1)
    return report

if 'preview' in sys.argv:
    validate([1])
    render('draft',560,5,views)


def publish():
    blend = ROOT/'Jerry_Character_Rev7.blend'
    glb = ROOT/'Jerry_Game_Rev7.glb'
    assert not blend.exists() and not glb.exists(), 'Revision 7 already exists'
    report = validate([1,23,45,68,90])
    dg = bpy.context.evaluated_depsgraph_get()
    for name in ('Smile', 'Beak', 'Rounded_frames.L', 'Rounded_frames.R', 'Mouth_lining'):
        obj = objects['Jerry_'+name]
        tree = BVHTree.FromObject(obj, dg)
        faces = obj.data.polygons
        assert all(set(faces[a].vertices) & set(faces[b].vertices)
                   for a,b in tree.overlap(tree)), name
    assert all(not part['collisions'] for pose in report.values() for part in pose.values())
    bpy.ops.object.select_all(action='DESELECT')
    for obj in scene.objects:
        if obj.name.startswith('Jerry_') and obj.type in {'MESH','ARMATURE'} and not obj.hide_render:
            obj.hide_set(False)
            obj.select_set(True)
    bpy.context.view_layer.objects.active = rig
    scene['Jerry_revision'] = '7 - portrait, sculpted smile and swept frames'
    bpy.ops.wm.save_as_mainfile(filepath=str(blend))
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format='GLB', use_selection=True,
                              export_animations=True, export_animation_mode='ACTIONS',
                              export_skins=True, export_yup=True, export_apply=False)
    with glb.open('rb') as f:
        f.seek(12)
        size, kind = struct.unpack('<II', f.read(8))
        data = json.loads(f.read(size))
    nodes = data['nodes']
    bones = {nodes[j]['name'] for skin in data['skins'] for j in skin['joints']}
    assert {'head','jaw','eye.L','eye.R','thigh.L','thigh.R','upper_arm.L',
            'upper_arm.R','tail.01','propeller'} <= bones
    assert all('skin' in n for n in nodes if 'mesh' in n)
    assert not data.get('cameras') and not any('Studio' in n.get('name','') for n in nodes)
    assert all('bufferView' in image for image in data['images'])
    primitives = [p for m in data['meshes'] for p in m['primitives']]
    assert any('COLOR_0' in p['attributes'] for p in primitives)
    stats = dict(triangles=sum(data['accessors'][p['indices']]['count']//3 for p in primitives),
                 bones=len(bones), animations=[a['name'] for a in data['animations']],
                 embedded_images=len(data['images']), bytes=glb.stat().st_size)
    print(stats, flush=True)
    assert 'Jerry_Idle' in stats['animations']
    (ROOT/'review'/'validation7.json').write_text(
        json.dumps(dict(revision=7, frames=report, export=stats), indent=2)+'\n')


if 'publish' in sys.argv:
    publish()
if 'portraits' in sys.argv:
    render('revision7',800,14,views)
