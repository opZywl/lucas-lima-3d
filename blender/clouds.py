import math
import os
import sys
import time

import bpy
import numpy as np
import openvdb as vdb

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'blender'))
import kit

WORK = os.path.join(ROOT, 'blender', 'out', 'clouds')
SPAN = (4.0, 4.0 * 132 / 256, 2.0)
LIGHTS = {'right': (1, 0, 0), 'left': (-1, 0, 0), 'top': (0, 0, 1), 'bottom': (0, 0, -1), 'front': (0, -1, 0), 'back': (0, 1, 0)}

options = dict(a.split('=') for a in kit.args() if '=' in a)
indices = [int(a) for a in kit.args() if a.isdigit()]
samples = int(options.get('samples', 96))
width = int(options.get('width', 512))

kit.reset()
kit.gpu()
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'GPU'
scene.cycles.samples = samples
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = 0.02
scene.cycles.use_denoising = True
scene.cycles.volume_bounces = 14
scene.cycles.max_bounces = 16
scene.cycles.volume_preview_step_rate = 1.0
scene.render.film_transparent = True
scene.render.resolution_x = width
scene.render.resolution_y = width // 2
scene.render.image_settings.file_format = 'OPEN_EXR'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.color_depth = '16'
scene.view_settings.view_transform = 'Raw'
scene.world = scene.world or bpy.data.worlds.new('void')
scene.world.use_nodes = True
for node in scene.world.node_tree.nodes:
    if node.type == 'BACKGROUND':
        node.inputs['Color'].default_value = (0, 0, 0, 1)
        node.inputs['Strength'].default_value = 0

camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 4.0
camera.location = (0, -12, 0)
camera.rotation_euler = (math.pi / 2, 0, 0)
scene.collection.objects.link(camera)
scene.camera = camera

lamp = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
lamp.data.energy = 1.0
lamp.data.angle = math.radians(14)
scene.collection.objects.link(lamp)

fog = bpy.data.materials.new('cloud')
fog.use_nodes = True
tree = fog.node_tree
tree.nodes.clear()
end = tree.nodes.new('ShaderNodeOutputMaterial')
body = tree.nodes.new('ShaderNodeVolumePrincipled')
body.inputs['Color'].default_value = (0.995, 0.995, 0.995, 1)
body.inputs['Density'].default_value = 1.0
body.inputs['Anisotropy'].default_value = 0.38
tree.links.new(body.outputs['Volume'], end.inputs['Volume'])

from mathutils import Vector

for index in indices:
    start = time.time()
    density = np.load(os.path.join(WORK, f'field_{index}.npy'))
    grid = vdb.FloatGrid()
    grid.copyFromArray(density)
    grid.name = 'density'
    voxel = SPAN[0] / density.shape[0]
    grid.transform = vdb.createLinearTransform(voxelSize=voxel)
    grid.gridClass = vdb.GridClass.FOG_VOLUME
    path = os.path.join(WORK, f'field_{index}.vdb')
    vdb.write(path, grids=[grid])
    data = bpy.data.volumes.new(f'cloud {index}')
    data.filepath = path
    data.materials.append(fog)
    cloud = bpy.data.objects.new(f'cloud {index}', data)
    cloud.location = [-span / 2 for span in SPAN]
    scene.collection.objects.link(cloud)
    for name, way in LIGHTS.items():
        lamp.rotation_euler = Vector(way).to_track_quat('Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(WORK, f'{index}_{name}.exr')
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cloud)
    print(f'nuvem {index}: {time.time() - start:.1f}s', flush=True)
