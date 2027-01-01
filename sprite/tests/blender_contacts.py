"""Measure support-foot drift after adding forward travel to an in-place clip."""
import bpy, json, sys
from pathlib import Path
from mathutils import Vector

folder = Path(sys.argv[-1])
for name in ['Nox','Chevalier']:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(folder / (name+'.glb')))
    rig = next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
    info = json.loads((folder / (name+'.json')).read_text())
    for track in rig.animation_data.nla_tracks:
        track.mute=True
    for m, move in enumerate(['Marche','Course']):
        action=next(a for a in bpy.data.actions if a.name.startswith(move))
        rig.animation_data.action=action
        lo,hi=action.frame_range
        span=2 if m==0 else 1
        worst=0
        for bone,center in [('Foot_R',0),('Foot_L',4)]:
            points=[]
            for i in range(-4*span,4*span+1):
                f=i/4
                time=lo+((center+f)%8)*(hi-lo)/8
                bpy.context.scene.frame_set(int(time),subframe=time-int(time))
                p=rig.matrix_world @ rig.pose.bones[bone].head
                points.append(Vector((p.x,p.y-f*info['travelPerFrame'][m],p.z)))
            worst=max(worst,max((p-points[0]).length for p in points))
        print(name,move,'drift (mm)',round(worst*1000,4))
        assert worst < .001
