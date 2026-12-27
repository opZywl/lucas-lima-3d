export const FULL = 32767
export const RULE = 2 ** -8

export const notch = (reach: number, spare = 1) => 2 ** Math.ceil(Math.log2((reach * spare) / FULL))
export const onRule = (value: number, rule = RULE) => Math.round(value / rule) * rule
