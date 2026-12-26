import { REVISION } from 'three/webgpu'
import { getCurrentStack, setCurrentStack } from 'three/tsl'

const KNOWN = '188'
const STEPS = ['setup', 'analyze', 'generate'] as const
const SIDES = ['fragment', 'vertex', 'compute'] as const

const skipped = (builder: any, node: any) => {
  if (node.assignable !== true) return false
  const data = builder.getDataFromNode(node)
  return data.forceDeclaration !== true && data.assign !== true && data.statement !== true
}

const silent = (builder: any, node: any) => {
  if (builder.getNodeProperties(node).callsFunction !== true && node.isDeadCode(builder)) return true
  const parents = builder.getDataFromNode(node, 'any').stages?.[builder.shaderStage]
  return node.isVarNode && parents?.length === 1 && parents[0]?.isStackNode
}

function inside(builder: any, stack: any, work: () => void) {
  const before = getCurrentStack()
  setCurrentStack(stack)
  builder.setActiveStack(stack)
  work()
  builder.removeActiveStack(stack)
  setCurrentStack(before as any)
}

function* setUp(builder: any, stack: any) {
  for (let i = 0; i < stack.nodes.length; i++) {
    const node = stack.nodes[i]
    if (skipped(builder, node)) continue
    inside(builder, stack, () => stack._buildNode(builder, node))
    yield
  }
  stack.build(builder)
}

function* write(builder: any, stack: any) {
  const kind = stack.getNodeType(builder)
  const flow: { code: string; result?: unknown } = { code: '' }
  const say = (work: () => void) => {
    const before = builder.flow
    builder.flow = flow
    inside(builder, stack, work)
    builder.flow = before
  }
  for (let i = 0; i < stack.nodes.length; i++) {
    const node = stack.nodes[i]
    if (skipped(builder, node) || silent(builder, node)) continue
    say(() => stack._buildNode(builder, node, 'void'))
    yield
  }
  const last = stack.outputNode
  say(() => {
    const made = last.build(builder, kind)
    if (last.getNodeType(builder) !== 'void') flow.result = made
  })
  builder.flowsData.set(stack, flow)
}

export function* weave(builder: any): Generator<void> {
  if (REVISION !== KNOWN) return void builder.build()
  builder.prebuild()
  yield
  for (const step of STEPS) {
    builder.setBuildStage(step)
    if (builder.context.position?.isNode) builder.flowNodeFromShaderStage('vertex', builder.context.position)
    for (const shader of SIDES) {
      builder.setShaderStage(shader)
      for (const node of builder.flowNodes[shader]) {
        const long = node.isStackNode && node.outputNode
        if (step === 'setup' && long) yield* setUp(builder, node)
        else if (step === 'generate' && long) yield* write(builder, node)
        else if (step === 'generate') builder.flowNode(node)
        else node.build(builder)
        yield
      }
    }
  }
  builder.setBuildStage(null)
  builder.setShaderStage(null)
  builder.buildCode()
  builder.buildUpdateNodes()
}
