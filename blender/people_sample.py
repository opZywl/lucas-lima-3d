import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from people_rig import BONES, SOURCE
import addon_utils

BASE = os.path.join(SRC, 'people')
TARGET = os.path.join(BASE, 'clips')
os.makedirs(TARGET, exist_ok=True)
addon_utils.enable('io_scene_fbx')
AXES = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], 'f8')


def sample(name):
    out = os.path.join(TARGET, name + '.npz')
    if os.path.exists(out):
        return
    reset()
    bpy.ops.import_scene.fbx(filepath=os.path.join(BASE, 'anim', name + '.fbx'), use_custom_props=False, ignore_leaf_bones=False)
    scene = bpy.context.scene
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    helper = bpy.data.objects.get('MotionExtractionHelper')
    action = rig.animation_data.action
    first, last = (int(round(v)) for v in action.frame_range)
    bones = [rig.pose.bones['Bip01 ' + SOURCE[b]] for b in BONES]
    count = last - first + 1
    rot = np.empty((count, len(BONES), 3, 3), 'f4')
    pos = np.empty((count, len(BONES), 3), 'f4')
    com = np.empty((count, 3), 'f4')
    move = np.zeros((count, 3), 'f4')
    turn = np.zeros((count, 3, 3), 'f4')
    for i in range(count):
        scene.frame_set(first + i)
        world = rig.matrix_world
        com[i] = AXES @ np.array(world.translation)
        for j, bone in enumerate(bones):
            m = world @ bone.matrix
            pos[i, j] = AXES @ np.array(m.translation)
            rot[i, j] = AXES @ np.array(m.to_3x3().normalized())
        if helper:
            move[i] = AXES @ np.array(helper.matrix_world.translation)
            turn[i] = AXES @ np.array(helper.matrix_world.to_3x3().normalized())
    np.savez_compressed(out, rot=rot, pos=pos, com=com, move=move, turn=turn, fps=scene.render.fps)
    print(f'{name}: {count} quadros, helper {np.round(move[-1] - move[0], 3).tolist()}, com {np.round(com[-1] - com[0], 3).tolist()}')


start = time.time()
names = args()
if names[:1] == ['todos']:
    names = sorted(f[:-4] for f in os.listdir(os.path.join(BASE, 'anim')) if f.endswith('.fbx'))
for name in names:
    if time.time() - start > 50:
        break
    sample(name)
print('prontos', len(os.listdir(TARGET)))
