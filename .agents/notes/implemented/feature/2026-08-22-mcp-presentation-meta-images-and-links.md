# Agent Note: MCP results project their images and `ui_url` into `tool/result.meta`, and the tool card renders them

Status: implemented

English | [中文](2026-08-22-mcp-presentation-meta-images-and-links.zh.md)

## Problem

An MCP server that produces something a person must look at — a rendered picture, a page in another application — had no way to show it in the Web GUI. An image content block reaches the model only when the model route admits image input; otherwise the bridge replaces it with a placeholder text block and the bytes are gone from every surface. A server that names its page (`ui_url` in `structuredContent`, the common "this result has a page" convention) had no channel at all: the URL sat inside the JSON text, unrecognized and often relative to a host the server does not know.

The core already owns the right seam: `tool/result.meta` is the tool-private, replayable, UI-only payload that `output.presentationMeta` derives from the canonical value ([canonical tool-output contract](../architecture/2026-07-20-canonical-tool-output-contract.md)). `dsh-mcp-client` did not fill it.

## Decision

`dsh-mcp-client`'s bridge publishes `output.presentationMeta` as a pure projection of the canonical MCP value (so replay reproduces it without I/O):

- `images`: every well-formed image block (declared `image/png|jpeg|webp|gif`, canonical base64) as `{ index, mediaType, data }`, whatever the model route admits. The model-facing projection is unchanged — a model that cannot take images still reads the placeholder text; the bytes now live in the durable `tool/result.meta` for the UI.
- `links`: the server's `ui_url` (top level of `structuredContent`, or under its `value`), resolved against the row's new `uiRoot` config when relative, as `{ href }`. `uiRoot` is a per-row deployment choice (the console the server's pages live on); empty passes the URL through.

`dsh-client-ui-tool` consumes the meta in the generic card: a thumbnail strip (240px long edge; click toggles one image to the row width) and "↗ path" link chips above the IN/OUT pair, and — collapsed — a count badge (`图 ×N` / `N image(s)`) and a page badge. A chip dispatches the cancelable `window` event `dsh:presentation-link` (`{ href, toolName }`); when nothing claims it the chip opens a new window, so a deployment can take over link handling with one listener instead of a card fork.

`IConversation.selectView(viewId)` joins `send` on the conversation service (scope-addressed the same way): the one API a plugin needs to bring its own registered `conversation.view` forward after it has something to show.

A keyless snapshot (`examples/headless-agent`, `mcp-presentation-meta`) runs the real headless profile against the stdio fixture server's `render` tool and pins the `tool/result` event: `meta.images[0]` is the PNG, `meta.links[0]` is the `uiRoot`-resolved page, and the model-facing content is text only.

## Alternatives considered

**Admit the image into the model message whenever the UI wants it.** Rejected: model-visible ⟺ logged is already satisfied by the placeholder, and what the model sees must follow the model's own capability, not the UI's. `meta` is the channel the core built for exactly this split.

**Store a content-addressed reference instead of base64 in `meta`.** Deferred: it needs an asynchronous meta hook the bridge does not have (attachment saving is the model-route path). The duplicated base64 costs log size, not correctness; the hook can replace it without changing the event.

**Render images and links in a separate UI package instead of the generic card.** Rejected: the generic card is where an unregistered MCP tool already renders; a registered `tool.call.toolview` owner keeps full control, and the claimable `dsh:presentation-link` event leaves link handling open to other packages.

## Consequences

A result's `meta` grows by the image bytes it carries (the session log duplicates what the attachment store may also hold). Consumers that relied on MCP results never carrying `meta` see a JSON object there now; the core never interprets it. `uiRoot` is optional and unset by default, so existing rows resolve nothing and `links` only appears when a server names a page.
