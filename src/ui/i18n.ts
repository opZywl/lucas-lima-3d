import type { Lang, Text } from '../types'
import { readStore } from './storage.ts'

export const same = (value: string): Text => ({ en: value, pt: value })

export const detectLang = (): Lang => {
  const saved = readStore<{ lang?: unknown }>('settings')?.lang
  if (saved === 'en' || saved === 'pt') return saved
  return navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en'
}

export const htmlLang = (lang: Lang) => (lang === 'pt' ? 'pt-BR' : 'en')

export class Locale {
  lang: Lang
  #bindings: { node: Node; text: Text; attribute: string }[] = []

  constructor(lang: Lang) {
    this.lang = lang
  }

  t = (text: Text) => text[this.lang]

  bind<T extends Element>(node: T, text: Text, attribute = ''): T {
    const known = this.#bindings.find((binding) => binding.node === node && binding.attribute === attribute)
    if (known) known.text = text
    else this.#bindings.push({ node, text, attribute })
    this.#write(node, text, attribute)
    return node
  }

  set(lang: Lang) {
    this.lang = lang
    for (const { node, text, attribute } of this.#bindings) this.#write(node, text, attribute)
  }

  #write(node: Node, text: Text, attribute: string) {
    if (attribute) (node as Element).setAttribute(attribute, this.t(text))
    else node.textContent = this.t(text)
  }
}
