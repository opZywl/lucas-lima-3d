import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createStage } from './stage.ts'

const stage = await createStage({ eye: [6, 4, 9], at: [0, 0.8, -1] })
const gltf = await new GLTFLoader().loadAsync(`/${new URLSearchParams(location.search).get('glb') ?? 'blender/out/kit_test.glb'}`)
gltf.scene.traverse((o: any) => o.isMesh && (o.castShadow = o.receiveShadow = true))
stage.scene.add(gltf.scene)
await stage.start()
