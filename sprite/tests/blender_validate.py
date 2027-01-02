import bpy, math, sys, os
for name in ['Nox','Chevalier']:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=os.path.join(sys.argv[-1],name+'.glb'))
 arm=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
 mesh=next(o for o in bpy.context.scene.objects if o.type=='MESH')
 print(name, len(arm.data.bones),len(mesh.data.vertices),len(mesh.vertex_groups),[a.name for a in bpy.data.actions],list(mesh.data.color_attributes.keys()))
 assert len(arm.data.bones)==(18 if name=="Nox" else 16) and len(bpy.data.actions)==5
 if name=="Nox":
  assert arm.data.bones['RearProp'].parent.name=='Hips'
  assert arm.data.bones['RearTip'].parent.name=='RearProp'
  tip=mesh.vertex_groups['RearTip'].index
  assert any(g.group==tip and g.weight>.5 for v in mesh.data.vertices for g in v.groups)
  prop=mesh.vertex_groups['RearProp'].index
  assert any(g.group==prop and g.weight>.5 for v in mesh.data.vertices for g in v.groups)
 for track in arm.animation_data.nla_tracks:track.mute=True
 for action in bpy.data.actions:
  arm.animation_data.action=action
  frames=[]
  bends=[]
  for i in range(9):
   t=action.frame_range[0]+(action.frame_range[1]-action.frame_range[0])*i/8
   bpy.context.scene.frame_set(int(t),subframe=t-int(t))
   if name=="Nox":bends.append(arm.pose.bones["RearTip"].matrix_basis.to_quaternion())
   obj=mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
   coords=[obj.matrix_world@v.co for v in list(obj.data.vertices)[::23]]
   assert all(math.isfinite(x) for v in coords for x in v)
   frames.append(coords)
  if name=="Nox" and action.name.startswith(("Marche","Course","Repos","Saut")):
   assert max(q.rotation_difference(bends[0]).angle for q in bends)>.01, action.name
  err=max((x-y).length for x,y in zip(frames[0],frames[-1]))
  delta=max((x-y).length for fr in frames[1:] for x,y in zip(frames[0],fr))
  print(action.name,'motion',round(delta,3),'loop error',round(err,6))
  assert delta>.001 and err<.001
print('ALL PASSED')
