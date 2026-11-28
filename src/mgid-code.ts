import { parseFragment, type DefaultTreeAdapterTypes } from 'parse5'
import { mgidScriptURL } from './legacy-integrations'

export function mgidWidgetFromCode(code?: string | null) {
  if (!code?.trim()) return null
  const widgets: string[] = []
  const scripts: string[] = []
  function collect(node: DefaultTreeAdapterTypes.ChildNode) {
    if (!('tagName' in node) || node.namespaceURI !== 'http://www.w3.org/1999/xhtml') return
    const attributes = Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]))
    if (node.tagName === 'div' && attributes['data-type'] === '_mgwidget') {
      widgets.push(attributes['data-widget-id']?.trim() ?? '')
    }
    if (node.tagName === 'script' && 'src' in attributes) scripts.push(attributes.src.trim())
    for (const child of node.childNodes) collect(child)
  }
  for (const node of parseFragment(code).childNodes) collect(node)

  const [widgetId] = widgets
  if (widgets.length !== 1 || !/^\d{1,20}$/.test(widgetId)) return null
  const scriptURLs = new Set<string>()
  for (const source of scripts) {
    const site = /^(?:https:)?\/\/jsc\.mgid\.com\/site\/(\d{1,20})\.js$/i.exec(source)
    if (!site) return null
    scriptURLs.add(`https://jsc.mgid.com/site/${site[1]}.js`)
  }
  if (scriptURLs.size > 1) return null
  const scriptURL = [...scriptURLs][0] ?? mgidScriptURL
  return scriptURL ? { widgetId, scriptURL } : null
}
