import url from '../../node_modules/@dimforge/rapier3d-compat/dist/rapier_wasm3d_bg.wasm?url'

let loading: Promise<WebAssembly.Module | ArrayBuffer> | undefined

const whole = async () => (await fetch(url)).arrayBuffer()

export const streamed = () => (loading ??= WebAssembly.compileStreaming(fetch(url)).catch(whole))
