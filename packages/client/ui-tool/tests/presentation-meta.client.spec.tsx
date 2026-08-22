// @vitest-environment jsdom
// Presentation images: a settled result whose `meta` carries `{ images }` shows a
// thumbnail strip in the expanded row, whatever the model route admitted.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import type { RunningToolCall, ToolResultNode } from '@deepseek-ai/dsh-client-runtime/client'
import { makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import { zh as commonZh } from '@deepseek-ai/dsh-client-locale/src/locales/zh.ts'
import { GenericToolCard, type GenericToolCardProps } from '../src/client/tool/toolviews/GenericToolCard.tsx'
import { PRESENTATION_LINK_EVENT, presentationImages, presentationLinks } from '../src/client/tool/models/presentation-meta-model.ts'
import { zh } from '@deepseek-ai/dsh-client-ui-conversation/src/client/locales.ts'

const t: GenericToolCardProps['t'] = makeTranslate(zh, commonZh)

afterEach(cleanup)

const PNG = 'iVBORw0KGgo='

function settled(meta: unknown): ToolResultNode {
  return {
    kind: 'tool-result', seq: 2, time: 2_000, callId: 'c1',
    call: { name: 'mcp__diecast__render_toolpath', argsRaw: '{"toolpath_path":"/tmp/x.json"}' },
    callTime: 1_000,
    content: [{ type: 'text', text: '{"ok":true}' }], isError: false, callView: null, resultView: null, subCalls: [],
    ...(meta === undefined ? {} : { meta }),
  }
}

describe('presentation images model', () => {
  it('reads well-formed entries in order and rejects the rest', () => {
    const images = presentationImages('mcp__x__t', settled({ images: [
      { index: 0, mediaType: 'image/png', data: PNG },
      { index: 1, mediaType: 'text/plain', data: PNG },
      { index: 2, mediaType: 'image/jpeg', data: 'not base64!' },
      { index: 3, mediaType: 'image/webp', data: PNG },
      'junk',
    ] }))
    expect(images).toEqual([
      { src: `data:image/png;base64,${PNG}`, alt: 'mcp__x__t image #0' },
      { src: `data:image/webp;base64,${PNG}`, alt: 'mcp__x__t image #3' },
    ])
  })

  it('yields nothing for a running call, absent meta, or a foreign meta shape', () => {
    const running: RunningToolCall = { callId: 'c1', name: 'mcp__x__t', argsRaw: '{}', time: 1_000 } as unknown as RunningToolCall
    expect(presentationImages('mcp__x__t', running)).toEqual([])
    expect(presentationImages('mcp__x__t', settled(undefined))).toEqual([])
    expect(presentationImages('mcp__x__t', settled({ files: [] }))).toEqual([])
    expect(presentationImages('mcp__x__t', settled({ images: 'no' }))).toEqual([])
  })
})

describe('GenericToolCard image strip', () => {
  it('shows the thumbnails when expanded and toggles one to full size on click', () => {
    const props: GenericToolCardProps = {
      callId: 'c1', toolName: 'mcp__diecast__render_toolpath', block: settled({ images: [{ index: 1, mediaType: 'image/png', data: PNG }] }), openFile: vi.fn(), t,
    }
    const view = render(<GenericToolCard {...props} />)
    const row = view.container.querySelector('[data-variant="others"]')!
    fireEvent.click(row.querySelector('[role="button"], button')!)
    const img = view.container.querySelector('img')!
    expect(img).not.toBeNull()
    expect(img.getAttribute('src')).toBe(`data:image/png;base64,${PNG}`)
    expect(img.getAttribute('alt')).toBe('mcp__diecast__render_toolpath image #1')
    const button = img.closest('button')!
    expect(button.hasAttribute('data-zoomed')).toBe(false)
    fireEvent.click(button)
    expect(button.hasAttribute('data-zoomed')).toBe(true)
    fireEvent.click(button)
    expect(button.hasAttribute('data-zoomed')).toBe(false)
  })

  it('renders no strip without presentation images', () => {
    const props: GenericToolCardProps = {
      callId: 'c1', toolName: 'mcp__diecast__render_toolpath', block: settled(undefined), openFile: vi.fn(), t,
    }
    const view = render(<GenericToolCard {...props} />)
    expect(view.container.querySelector('img')).toBeNull()
  })
})

describe('collapsed-row presentation badges', () => {
  it('advertises an image count on the folded row before it is expanded', () => {
    const props: GenericToolCardProps = {
      callId: 'c1', toolName: 'mcp__diecast__render_toolpath',
      block: settled({ images: [{ index: 1, mediaType: 'image/png', data: PNG }, { index: 2, mediaType: 'image/png', data: PNG }] }),
      openFile: vi.fn(), t,
    }
    const view = render(<GenericToolCard {...props} />)
    // No expansion click; the thumbnails are still hidden but the badge shows.
    expect(view.container.querySelector('img')).toBeNull()
    expect(view.getByText('图 ×2')).toBeTruthy()
  })

  it('offers a page badge on the folded row that opens the first link without expanding', () => {
    const block = settled({ links: [{ href: 'http://127.0.0.1:8600/panel/part/plate?view=guide' }] })
    const props: GenericToolCardProps = { callId: 'c1', toolName: 'mcp__diecast__part_status', block, openFile: vi.fn(), t }
    const view = render(<GenericToolCard {...props} />)
    const badge = view.getByText('页面').closest('button')!
    // Still collapsed: the expanded link row is not rendered.
    expect([...view.container.querySelectorAll('button')].some(b => b.textContent?.startsWith('↗'))).toBe(false)
    const seen: string[] = []
    const claim = (event: Event) => { seen.push((event as CustomEvent<{ href: string }>).detail.href); event.preventDefault() }
    window.addEventListener(PRESENTATION_LINK_EVENT, claim)
    fireEvent.click(badge)
    window.removeEventListener(PRESENTATION_LINK_EVENT, claim)
    expect(seen).toEqual(['http://127.0.0.1:8600/panel/part/plate?view=guide'])
    // The badge click opened the link, not the row: still no expanded strip.
    expect(view.container.querySelector('img')).toBeNull()
  })
})

describe('presentation links', () => {
  it('reads links with a default path label and renders them as buttons', () => {
    const block = settled({ links: [{ href: 'http://127.0.0.1:8600/panel/part/plate?view=validate' }, { href: 'http://x/y', label: 'Y' }, { nope: 1 }] })
    expect(presentationLinks(block)).toEqual([
      { href: 'http://127.0.0.1:8600/panel/part/plate?view=validate', label: '/panel/part/plate?view=validate' },
      { href: 'http://x/y', label: 'Y' },
    ])
    const props: GenericToolCardProps = { callId: 'c1', toolName: 'mcp__diecast__validate_toolpath', block, openFile: vi.fn(), t }
    const view = render(<GenericToolCard {...props} />)
    fireEvent.click(view.container.querySelector('[data-variant="others"] [role="button"], [data-variant="others"] button')!)
    const buttons = [...view.container.querySelectorAll('button')].filter(b => b.textContent?.startsWith('↗'))
    expect(buttons.map(b => b.textContent)).toEqual(['↗ /panel/part/plate?view=validate', '↗ Y'])
  })

  it('a click dispatches the presentation-link event and only opens a tab when nobody claims it', () => {
    const block = settled({ links: [{ href: 'http://127.0.0.1:8600/panel/project' }] })
    const props: GenericToolCardProps = { callId: 'c1', toolName: 'mcp__diecast__project_status', block, openFile: vi.fn(), t }
    const view = render(<GenericToolCard {...props} />)
    fireEvent.click(view.container.querySelector('[data-variant="others"] [role="button"], [data-variant="others"] button')!)
    const link = [...view.container.querySelectorAll('button')].find(b => b.textContent?.startsWith('↗'))!
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const seen: string[] = []
    const claim = (event: Event) => { seen.push((event as CustomEvent<{ href: string }>).detail.href); event.preventDefault() }
    window.addEventListener(PRESENTATION_LINK_EVENT, claim)
    fireEvent.click(link)
    expect(seen).toEqual(['http://127.0.0.1:8600/panel/project'])
    expect(open).not.toHaveBeenCalled()
    window.removeEventListener(PRESENTATION_LINK_EVENT, claim)
    fireEvent.click(link)
    expect(open).toHaveBeenCalledWith('http://127.0.0.1:8600/panel/project', '_blank', 'noopener')
    open.mockRestore()
  })
})
