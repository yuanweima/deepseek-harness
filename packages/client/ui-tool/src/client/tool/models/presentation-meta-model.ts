/**
 * Pure derivation of a settled result's presentation payload from
 * `tool/result.meta`. The producer contract (the MCP client bridge publishes
 * it, whatever the model route admits) is `{ images?: [{ index, mediaType,
 * data }], links?: [{ href, label? }] }` — images as canonical base64, links as
 * absolute or root-relative URLs; anything else yields nothing. Data URLs are
 * built here so the row needs no host round trip to show a picture.
 */
import type { ToolCallBlock } from '@deepseek-ai/dsh-client-runtime/client'
import type { PresentationImage, PresentationLink } from '../components/ToolRow.tsx'

/** DOM event name a presentation link click dispatches on `window` before falling back to `window.open`. */
export const PRESENTATION_LINK_EVENT = 'dsh:presentation-link'

/** Detail of {@link PRESENTATION_LINK_EVENT}: a listener that handles the link calls `preventDefault()`. */
export interface PresentationLinkEventDetail {
  href: string
  toolName: string
}

const IMAGE_MEDIA_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
const CANONICAL_BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Presentation images of a settled result, or an empty list.
 * @param toolName - the wire tool name, used for the accessible label.
 * @param block - the frozen call slice; a running call has no result meta.
 * @returns data-URL images in content order.
 */
export function presentationImages(toolName: string, block: ToolCallBlock): PresentationImage[] {
  if (!('kind' in block)) return []
  const meta: unknown = block.meta
  if (!isRecord(meta) || !Array.isArray(meta.images)) return []
  const out: PresentationImage[] = []
  for (const entry of meta.images) {
    if (!isRecord(entry)) continue
    const { mediaType, data, index } = entry
    if (typeof mediaType !== 'string' || !IMAGE_MEDIA_TYPES.has(mediaType)) continue
    if (typeof data !== 'string' || data.length === 0 || !CANONICAL_BASE64.test(data)) continue
    const position = typeof index === 'number' ? ` #${index}` : ''
    out.push({ src: `data:${mediaType};base64,${data}`, alt: `${toolName} image${position}` })
  }
  return out
}

/**
 * Presentation links of a settled result, or an empty list.
 * @param block - the frozen call slice; a running call has no result meta.
 * @returns links in producer order; a label defaults to the URL's path.
 */
export function presentationLinks(block: ToolCallBlock): PresentationLink[] {
  if (!('kind' in block)) return []
  const meta: unknown = block.meta
  if (!isRecord(meta) || !Array.isArray(meta.links)) return []
  const out: PresentationLink[] = []
  for (const entry of meta.links) {
    if (!isRecord(entry) || typeof entry.href !== 'string' || entry.href.length === 0) continue
    const label = typeof entry.label === 'string' && entry.label.length > 0 ? entry.label : defaultLabel(entry.href)
    out.push({ href: entry.href, label })
  }
  return out
}

function defaultLabel(href: string): string {
  try {
    const url = new URL(href, 'http://relative.invalid')
    return `${url.pathname}${url.search}`
  } catch {
    return href
  }
}

/**
 * Open one presentation link: dispatch {@link PRESENTATION_LINK_EVENT} so an
 * embedding plugin may claim it (bring its own view forward), else a new tab.
 * @param href - the link.
 * @param toolName - the wire tool name, for the listener's routing.
 */
export function openPresentationLink(href: string, toolName: string): void {
  const detail: PresentationLinkEventDetail = { href, toolName }
  const claimed = !window.dispatchEvent(new CustomEvent(PRESENTATION_LINK_EVENT, { detail, cancelable: true }))
  if (!claimed) window.open(href, '_blank', 'noopener')
}
