# Agent Note: MCP results project their images and `ui_url` into `tool/result.meta`, and the tool card renders them

Status: implemented

[English](2026-08-22-mcp-presentation-meta-images-and-links.md) | 中文

## Problem

一个产出"需要人看一眼的东西"的 MCP server——一张渲染图、另一个应用里的一个页面——此前没有办法在 Web GUI 里把它显示出来。image 内容块只有在模型路由接受图片输入时才到达模型；否则桥接层把它换成一个占位文本块，字节就从所有界面上消失了。一个说明了自己页面的 server（`structuredContent` 里的 `ui_url`，即"这个结果有个页面"的常见约定）则根本没有通道：URL 躺在 JSON 文本里，无人识别，而且常常是相对于 server 并不知道的主机的相对路径。

core 本就拥有正确的接缝：`tool/result.meta` 是工具私有、可回放、仅供 UI 的载荷，由 `output.presentationMeta` 从规范值派生（[规范工具输出契约](../architecture/2026-07-20-canonical-tool-output-contract.zh.md)）。`dsh-mcp-client` 此前没有填它。

## Decision

`dsh-mcp-client` 的桥接层把 `output.presentationMeta` 发布为对规范 MCP 值的纯投影（因此回放无需 I/O 即可复现）：

- `images`：每个格式正确的 image 块（声明为 `image/png|jpeg|webp|gif`、规范 base64）投为 `{ index, mediaType, data }`，不论模型路由是否接受。面向模型的投影不变——不能读图的模型仍读到占位文本；字节如今落在持久的 `tool/result.meta` 里供 UI 使用。
- `links`：server 的 `ui_url`（`structuredContent` 顶层或其 `value` 之下），相对路径时按该行新增的 `uiRoot` 配置解析，投为 `{ href }`。`uiRoot` 是按行的部署选择（server 页面所在的控制台）；为空则原样透传。

`dsh-client-ui-tool` 在通用卡片里消费这份 meta：IN/OUT 对之上一条缩略图带（长边 240px；单击在"一张占满行宽"与缩略之间切换）与「↗ 路径」链接芯片；折叠时则是数量徽标（`图 ×N` / `N image(s)`）与页面徽标。芯片派发可取消的 `window` 事件 `dsh:presentation-link`（`{ href, toolName }`）；无人接管时芯片自行开新窗口，部署方用一个监听器即可接管链接处理，而不必 fork 卡片。

`IConversation.selectView(viewId)` 与 `send` 一起进入会话服务（作用域寻址方式相同）：插件在有东西可展示后把自己注册的 `conversation.view` 拉到前台所需的那一个 API。

一份 keyless 快照（`examples/headless-agent` 的 `mcp-presentation-meta`）用真实的 headless profile 调用 stdio fixture server 的 `render` 工具，并钉住 `tool/result` 事件：`meta.images[0]` 是那张 PNG，`meta.links[0]` 是按 `uiRoot` 解析后的页面，面向模型的内容只有文本。

## Alternatives considered

**只要 UI 想要就把图片塞进模型消息。** 否决：占位文本已满足"模型可见 ⟺ 已记日志"，模型看到什么必须跟随模型自身能力而非 UI 的需要。`meta` 正是 core 为这种分离建的通道。

**在 `meta` 里存内容寻址引用而非 base64。** 推迟：这需要桥接层没有的异步 meta 钩子（附件保存走的是模型路由那条路）。重复的 base64 代价是日志体积而非正确性；将来钩子可以替换它而不改事件。

**在单独的 UI 包而非通用卡片里渲染图片与链接。** 否决：通用卡片就是未注册 MCP 工具本来渲染的地方；注册了 `tool.call.toolview` 的所有者保有完全控制权，可被接管的 `dsh:presentation-link` 事件又把链接处理留给了其他包。

## Consequences

一个结果的 `meta` 会随它携带的图片字节增大（会话日志重复了附件存储也可能持有的内容）。依赖"MCP 结果从不携带 `meta`"的消费者现在会看到一个 JSON 对象；core 从不解释它。`uiRoot` 可选且缺省为空，因此既有行不解析任何东西，`links` 只在 server 说明了页面时出现。
