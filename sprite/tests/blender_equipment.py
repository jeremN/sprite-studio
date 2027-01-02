"""Verify separate skinned meshes, shared rig, animation and loop closure."""
import bpy, sys, math
from pathlib import Path
for folder in sys.argv[sys.argv.index('--')+1:]:
    for name in ['Nox','Chevalier']:
        for suffix in ['', '-swap']:
            path=Path(folder)/(name+suffix+'.glb')
            bpy.ops.wm.read_factory_settings(use_empty=True)
            bpy.ops.import_scene.gltf(filepath=str(path),disable_bone_shape=True)
            rigs=[o for o in bpy.context.scene.objects if o.type=='ARMATURE']
            meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
            print(path, [o.name for o in meshes],len(rigs),'rigs',len(bpy.data.actions),'clips')
            assert len(rigs)==1 and len(bpy.data.actions)==5
            rig=rigs[0]
            assert len(rig.data.bones)==(17 if name=='Nox' else 16)
            assert {'Top','Sleeves','Bottom','Boots'} <= {o.name for o in meshes}
            for obj in meshes:
                assert obj.find_armature()==rig and len(obj.data.vertices)>0
                assert len(obj.data.color_attributes)>0
                assert all(abs(sum(g.weight for g in v.groups)-1)<1e-4 for v in obj.data.vertices)
            for track in rig.animation_data.nla_tracks:
                track.mute=True
            moving=set()
            for action in bpy.data.actions:
                rig.animation_data.action=action
                lo,hi=action.frame_range
                start={}
                for step in (0,1,3,5,8):
                    t=lo+(hi-lo)*step/8
                    bpy.context.scene.frame_set(int(t),subframe=t-int(t))
                    deps=bpy.context.evaluated_depsgraph_get()
                    for obj in meshes:
                        posed=obj.evaluated_get(deps)
                        verts=posed.data.vertices
                        pts=[posed.matrix_world@verts[i].co for i in range(0,len(verts),max(1,len(verts)//100))]
                        assert all(math.isfinite(x) for p in pts for x in p)
                        if not step:
                            start[obj.name]=pts
                            continue
                        delta=max((a-b).length for a,b in zip(start[obj.name],pts))
                        if step==8:
                            assert delta<.001
                        elif delta>.001:
                            moving.add(obj.name)
            assert len(moving)==len(meshes)
print('ALL PASSED')
