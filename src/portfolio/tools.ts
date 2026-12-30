import type { Portfolio } from '../types.ts'

export const toolsOf = ({ stack }: Pick<Portfolio, 'stack'>) => [...new Set(stack.flatMap((group) => group.items))]
