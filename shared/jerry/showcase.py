"""Showcase the rigged Jerry portrait. Run in Blender on Jerry_Character_Rev7.blend."""
import bpy
import math
import sys
from mathutils import Vector
from pathlib import Path

root = Path(__file__).resolve().parent / 'review'
s = bpy.context.scene
cam = s.camera
r = s.render
s.objects['Studio floor'].hide_render = True
r.engine = 'BLENDER_EEVEE'
s.eevee.taa_render_samples = 48
r.resolution_percentage = 100
r.resolution_x, r.resolution_y = 864,1080
r.fps = 24
r.fps_base = 1
s.frame_start, s.frame_end = 1,144
r.use_persistent_data = True
cam.data.type = 'PERSP'
cam.data.dof.use_dof = False
cam.data.sensor_fit = 'VERTICAL'
cam.data.sensor_height = 36
cam.data.lens = 95
cam.animation_data_clear()
cam.data.animation_data_clear()
s.world.node_tree.nodes['Background'].inputs[1].default_value = .34

# A camera-relative soft vignette behind the model.
bpy.ops.mesh.primitive_plane_add(size=2)
wall = bpy.context.object
wall.parent = cam
wall.location = (0,0,-7)
wall.scale = (1.08,1.35,1)
mat = bpy.data.materials.new('Ivory cyclorama')
nt = mat.node_tree
uv = nt.nodes.new('ShaderNodeTexCoord')
dist = nt.nodes.new('ShaderNodeVectorMath')
dist.operation = 'DISTANCE'
nt.links.new(uv.outputs['UV'],dist.inputs[0])
dist.inputs[1].default_value = (.48,.56,0)
grad = nt.nodes.new('ShaderNodeValToRGB')
nt.links.new(dist.outputs['Value'],grad.inputs[0])
grad.color_ramp.elements[0].color = (2.2,1.93,1.6,1)
grad.color_ramp.elements[1].color = (.69,.51,.415,1)
grad.color_ramp.elements[1].position = .78
glow = nt.nodes.new('ShaderNodeEmission')
nt.links.new(grad.outputs[0],glow.inputs[0])
nt.links.new(glow.outputs[0],nt.nodes['Material Output'].inputs[0])
wall.data.materials.append(mat)
wall.visible_shadow = False

lights = []
for name, loc, power, size in [
    ('Key softbox', (-2.7,-3.9,4.5),570,2.5),
    ('Fill softbox',(3,-2.7,2.7),190,3.3),
    ('Rim softbox',(1.4,2.1,4.5),440,2.3)]:
    o = s.objects[name]
    o.data.use_shadow_jitter = True
    o.data.energy = power
    o.data.size = size
    lights.append((o,Vector(loc)))
def place(obj,position,aim):
    obj.location = position
    obj.rotation_euler = (aim-position).to_track_quat('-Z','Y').to_euler()

def pose(index):
    p = 2*math.pi*index/s.frame_end
    a = -math.radians(65)*math.sin(p)
    pull = .5-.5*math.cos(p)
    focus = Vector((0,-.17,1.617-.165*pull))
    elevation = .074+.057*math.sin(2*p)+.036*pull
    sight = Vector((math.sin(a)*math.cos(elevation),-math.cos(a)*math.cos(elevation),math.sin(elevation)))
    place(cam,focus+sight*(3.71+.84*pull+.14*math.sin(p)**2),focus)
    for o,v in lights:
        angle = a*.78
        c,d = math.cos(angle),math.sin(angle)
        place(o,Vector((v.x*c-v.y*d,v.y*c+v.x*d,v.z)),Vector((0,-.14,1.55)))

if 'test' in sys.argv:
    for k in [0,36,72,108]:
        s.frame_set(1+int(k*89/72)%89)
        pose(k)
        r.filepath = str(root / ('proof%d.png'%k))
        bpy.ops.render.render(write_still=True)

else:
    # Repeat the rig's original idle cycle twice in six seconds.
    rig = bpy.data.objects['Jerry_Rig']
    anim = rig.animation_data
    act = anim.action
    anim.action = None
    track = anim.nla_tracks.new()
    strip = track.strips.new('Portrait idle', 1, act)
    strip.scale = 72.0/(act.frame_range[1]-act.frame_range[0])
    strip.repeat = 2
    for k in range(s.frame_end+1):
        pose(k)
        for obj in (cam, *(o for o,v in lights)):
            obj.keyframe_insert('location',frame=k+1)
            obj.keyframe_insert('rotation_euler',frame=k+1)

    if hasattr(r.image_settings,'media_type'):
        r.image_settings.media_type = 'VIDEO'
    r.image_settings.file_format = 'FFMPEG'
    r.ffmpeg.format = 'MPEG4'
    r.ffmpeg.codec = 'H264'
    r.ffmpeg.constant_rate_factor = 'PERC_LOSSLESS'
    r.ffmpeg.ffmpeg_preset = 'GOOD'
    r.ffmpeg.audio_codec = 'NONE'
    r.ffmpeg.gopsize = 24
    r.use_file_extension = False
    r.filepath = str(root/'Jerry_Rev7.mp4')
    for frame in (1,19,37,55,73,91,109,127,145):
        s.frame_set(frame)
        print(frame, rig.pose.bones['propeller'].matrix_basis.to_quaternion(),flush=True)
    s.frame_set(1)
    bpy.ops.render.render(animation=True)
