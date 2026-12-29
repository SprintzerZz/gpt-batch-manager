# GPT Batch Manager

<p align="center">
  <img src="icons/icon-128.png" alt="GPT Batch Manager logo" width="128">
</p>

<p align="center">
  <a href="#中文">中文</a> · <a href="#english">English</a>
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/gpt-batch-manager/helnomgghmpdbdpofklcpcidaijbceag">Chrome 网上应用店 / Chrome Web Store</a>
</p>

<p align="center">
  <img src="store-assets/ui-showcase.png" alt="GPT Batch Manager v0.2.29 Dual-Mode UI Showcase" width="100%">
</p>

## 中文

正式发布 GitHub Release 时，请附上 `gpt-batch-manager-v<版本号>.zip`。版本号须与标签和 ZIP 内的 `manifest.json` 一致。Chrome Web Store 工作流会上传并送审，审核通过后在商店后台手动发布。在 Actions 中手动运行该工作流只检查商店访问权限。

GPT Batch Manager 是一款轻量的 Chrome / Edge 扩展。在 ChatGPT 侧栏勾选多条对话，即可批量归档、删除、移动到项目或导出列表。

### v0.2.39 更新内容

- 修复删除项目后，已失效的对话仍出现在“最近”和星标列表中的问题。插件会核对项目和未归档对话列表，并清除失效对话的勾选状态。
- 折叠文件夹或将对话移入其他项目时，保留仍然有效的对话。若服务器更新有延迟，插件会再次核对。无法完整读取列表时会保留原记录。
- 核对过程只读取列表，不会额外发送删除请求。

### v0.2.38 更新内容

- 批量移动只需选择一次项目，执行时不再逐条打开对话菜单。
- 单条对话返回 404 时继续处理后续对话。归档、移动和删除遇到短暂的服务错误会重试一次，未确认成功的对话保留勾选。

### v0.2.37 更新内容

- **修复批量移动与归档结束时的 `ReferenceError: confirmed is not defined` 报错**：移除 `runAction()` 清理块中误加的 `confirmed` 引用，确保批量归档和移动完成后工具栏按钮正常恢复可用，并在移动测试中补充未捕获异常与按钮解锁校验。

### v0.2.36 更新内容

- **全面增强用户设置持久化与跨窗口记忆**：完整保存界面模式、复古/现代各自配色、语言、「文件夹内显示标签」、「开启标星功能」以及「已标星」分组的折叠状态（`starredCollapsed`），同时写入 `chrome.storage.local`、`chrome.storage.sync` 与本地首帧缓存，再次打开设置弹窗或新 ChatGPT 窗口时零闪回自动恢复。
- **修复恢复竞态与弹窗交互阻塞**：改为按字段粒度合并异步恢复与实时变更，双路监听 `local` / `sync` 存储同步，并在设置弹窗加载完成后立即解锁控件与串行保存。

### v0.2.35 更新内容

- **新增对话标星功能（可在设置中开启）**：在扩展弹窗「功能选项」中新增「开启标星功能」开关（默认关闭）。开启后，侧栏每条对话旁增加星标按钮（点击不触发跳转、同对话双端同步），并在侧栏顶部自动挂载可折叠的「已标星」快捷分组。
- **跨分页直达与全主题适配**：顶部「已标星」分组支持直接打开已加载或历史未加载的标星对话、显示对应项目彩色标签、支持多标签页实时同步以及批量删除后自动清理；完整适配复古 / 现代双模式与明暗主题。

### v0.2.34 更新内容

- 「最近」中已识别项目归属的对话默认显示文件夹标签。「文件夹内显示标签」开关仍可控制已识别的项目区内的标签。
- 改善独立分组和延迟加载的侧栏识别。项目列表不可用时，尝试用侧栏已有的项目 ID 匹配对话。
- 设置页从扩展清单读取版本号。

### v0.2.33 更新内容

- **修复默认关闭「文件夹内显示标签」时「最近聊天」不显示标签的问题**：将标签归属判定由白名单 `recentLinks` 反转为黑名单 `folderLinks`，默认直接显示最近聊天的全部项目标签；勾选开启「文件夹内显示标签」后，同时显示最近聊天与展开项目目录内的子对话标签。
- **加固新版侧栏容器与按钮兜底边界**：新增项目分区容器边界识别（`findProjectsContainer`），修复 `sidebarProjects()` 按钮兜底误匹配折叠分组标题及对话菜单按钮的问题，修复 `events.sort` 父子包含顺序以及 `findSidebar()` 优先绑定最外层 `<nav>` / `<aside>` 容器。

### v0.2.32 更新内容

- **修复新版 ChatGPT「最近聊天」项目标签失效**：扩展中英文最近分区标题识别（覆盖「最近聊天」「最近对话」「历史」「Recent chats」等变体），新增与「项目」标题同构的后续分组探测以及独立 `#history` 容器兜底，防止网页改版后最近列表丢失项目标签。
- **双源项目归属补全与链接归一化**：新增 `/backend-api/conversations` 的 `gizmo_id` 双源补全与带 slug 项目链接归一化（`/g/g-p-<hex>-<slug>`），优先绑定 `<aside>` / `<nav>` 侧栏容器，并将新加载对话的查询冷却缩短至 15 秒、仅在 401/403 时停用本页重试。

### v0.2.31 更新内容

- **新增「文件夹内显示标签」开关**：在扩展设置弹窗中新增可选项（默认关闭，仅在「最近」区域显示项目标签），开启后展开的项目目录内也会实时显示并自动补全对应项目标签，偏好设置自动保存并同步到已打开的 ChatGPT 标签页。
- **界面工艺精修（Unslop Polish）**：统一 4px 间距网格与嵌套圆角、移除多余光晕与彩色外发光、统一 16px / 1.5px 线性图标与字重层级，并将版本号与选中计数改为克制的等宽数字呈现。

### v0.2.30 更新内容

- **修复新版 ChatGPT 移动目录识别失效**：移动弹窗升级为「侧栏 DOM + 后端项目接口」双引擎识别并自动合并去重，即使网页侧栏改版或目录处于折叠状态，也能完整列出全部目标项目；同时加固了对话菜单按钮探测、悬停触发与后端接口移动兜底。
- **统一项目标签显示范围**：项目目录展开后的子对话统一不再重复显示项目标签，界面更清爽；「最近 / 你的聊天」列表下的对话继续完整识别并显示对应彩色项目标签。

### v0.2.29 更新内容

- **双模式 UI 与专属配色体系**：点击扩展图标即可在 **复古模式** 与 **现代模式** 之间自由切换，并即时同步到当前 ChatGPT 标签页：
  - **复古模式（统一纸墨档案结构）**：提供 **纸墨档案**（默认，米白羊皮纸 / 深胡桃木 + 陶土红 / 暖铜）、**经典桌面**（暖米灰 + 经典海军蓝）、**琥珀仪器**（暖琥珀纸 / 深黑炭 + 琥珀金微光）3 套专属配色。
  - **现代模式（毛玻璃通透风）**：提供 **极简黑白**（默认，原生融入 ChatGPT 暗/亮色）、**科技蓝**（Linear 风格清爽蓝）、**静谧紫**（现代 AI 质感微靛紫）3 套专属配色。
- **全组件暗色 / 亮色自适应**：自动检测并实时跟随 ChatGPT 网页明暗主题，移除旧版硬编码绿色与刺眼纯白弹窗。
- **侧栏选中与项目标签美化**：升级为自定义 SVG 复选框（修复项目对话勾选后对勾消失的问题），选中态覆盖完整侧栏行并附带左侧指示条；复古模式采用方角框框项目标签，现代模式采用柔和圆角胶囊标签。
- **悬浮工具栏与项目选择器升级**：操作按钮新增极简线性图标，项目选择器新增搜索图标、`ESC` 键帽提示与与侧栏一致的项目彩色圆点，Toast 提示增加对勾图标与平滑过渡动画。
- **扩展设置弹窗升级**：弹窗界面随所选模式与配色实时换肤，并分别记忆复古与现代模式下各自上次使用的配色。

### 功能

- **批量选择**：逐条勾选，或使用「全选未归档」，一次选中所有未归档对话，包括尚未加载到侧栏的条目。
- **归档与删除**：批量归档或删除所选对话。确认删除后，对话会先从侧栏隐藏，删除失败的条目会恢复显示并保留勾选。
- **整理项目**：将侧栏中支持移动的对话批量移入已有项目，通过彩色标签辨认对话所属项目。
- **导出列表**：将所选对话的标题、链接和 ID 保存为 JSON，文件不包含对话正文。
- **主题与语言设置**：点击工具栏中的扩展图标，自由切换 **复古 / 现代** 模式、专属配色以及 **简体中文 / English** 界面语言，浏览器会自动记住你的选择。

### 安装

Chrome 用户可直接从 [Chrome 网上应用店](https://chromewebstore.google.com/detail/gpt-batch-manager/helnomgghmpdbdpofklcpcidaijbceag)安装。也可以手动安装本地版本：

1. 下载或克隆本仓库。
2. 打开 Chrome 的 `chrome://extensions` 或 Edge 的 `edge://extensions`，开启“开发者模式”。
3. 点击“加载已解压的扩展程序”，选择包含 `manifest.json` 的文件夹。
4. 打开或刷新 [ChatGPT](https://chatgpt.com/)。

### 使用

点击浏览器工具栏中的 GPT Batch Manager 图标，可以切换界面模式（复古 / 现代）、专属配色方案以及界面语言（简体中文 / English），设置会保存在当前浏览器中并实时应用到已打开的 ChatGPT 标签页。

勾选侧栏中的对话，或点击“全选未归档”，然后选择“归档”“移动”“导出”或“删除”。点击“移动”后，在弹窗中搜索并选择左侧项目；本次批量移动都会使用该项目。删除前会再次确认；确认后请保持 ChatGPT 页面打开，等待后台删除结果和失败项恢复。全选读取期间会显示进度，可点击 × 取消。

### 注意

删除、归档、移动、列出全部对话和折叠项目的标签识别使用 ChatGPT 网页的非公开接口，可能随网站更新而失效；移动需要能唯一识别目标项目 ID。折叠项目标签查询若返回 401/403，本页会停止重试；无法直接识别项目归属的“最近”对话可能不显示标签。标签识别使用项目名称和对话 ID，不请求对话正文。扩展只向当前 ChatGPT 网站发送请求，登录令牌仅保存在当前页面的内存中。删除是不可撤销的操作，建议先用少量不需要的对话测试。

扩展使用当前 ChatGPT 登录状态，无需另行注册。对话数据不会发送到开发者服务器。[隐私政策](PRIVACY.md)

## English

Attach `gpt-batch-manager-v<version>.zip` to a published GitHub release. The version must match the tag and the ZIP's `manifest.json`. The Chrome Web Store workflow uploads the package and submits it for review. After approval, publish it from the store dashboard. Running the workflow manually only checks store access.

GPT Batch Manager is a lightweight Chrome and Edge extension for organizing ChatGPT conversations. Select multiple chats directly in the sidebar to archive or delete them, move them to a project, or export a list.

### What's New in v0.2.39

- Fixed stale chats remaining in Recents and Starred after a project was deleted. The extension checks the project and unarchived chat lists and clears selections for missing chats.
- Chats stay visible when a folder is collapsed or a chat has moved to another project. The extension rechecks delayed updates and keeps existing entries if it cannot read the complete lists.
- These checks are read-only and never issue additional delete requests.

### What's New in v0.2.38

- Choose the destination once. Batch moves no longer open individual chat menus.
- Archive, move, and delete continue past individual 404s and retry transient server errors once. Unconfirmed chats stay selected.

### What's New in v0.2.37

- **Fixed `ReferenceError: confirmed is not defined` after batch move/archive**: Removed the stray `confirmed` reference from `runAction()`'s `finally` block so toolbar buttons reliably re-enable after archiving or moving conversations, and added unhandled-rejection and unlock assertions to the move smoke tests.

### What's New in v0.2.36

- **Resilient cross-window settings persistence**: Persists interface mode, per-mode palettes, language, folder-tag toggle, starred toggle, and the Starred section collapsed state (`starredCollapsed`) across `chrome.storage.local`, `chrome.storage.sync`, and a synchronous local cache so reopening the popup or a new ChatGPT window immediately restores your last settings without flicker.
- **Race-free restoration & responsive popup**: Switched content-script restoration to per-field tracking, added live sync listeners for both `local` and `sync` storage areas, unlocked popup controls immediately after loading settings, and serialized rapid saves.

### What's New in v0.2.35

- **Optional conversation starring**: Added an **Enable starred chats** toggle under **Features** in the extension popup (off by default). When enabled, each sidebar conversation displays an inline star button synced across duplicate rows, paired with a collapsible **Starred** quick-access section at the top of the sidebar.
- **Cross-page access & theme sync**: Clicking a starred item switches smoothly via the live sidebar link or opens older unloaded conversations directly, preserves project color tags, syncs across tabs via `chrome.storage.local`, cleans up confirmed deletions, and matches both Retro and Modern light/dark themes.

### What's New in v0.2.34

- Recents shows folder labels by default for conversations with known project membership. The folder toggle controls labels in recognized project sections.
- Improved detection of separate or late-loading sidebar sections. If the project list is unavailable, the extension attempts to match chats using project IDs from the sidebar.
- The settings popup reads the version from the extension manifest.

### What's New in v0.2.33

- **Fixed Recents tags only appearing when "Show tags in folders" was enabled**: Inverted tag placement from opt-in `recentLinks` to opt-out `folderLinks`, so Recents chats always show project tags by default, while enabling **Show tags in folders** displays tags on both Recents and expanded project folder chats.
- **Hardened sidebar section boundaries & button fallback**: Added `findProjectsContainer()` section boundary detection, prevented `sidebarProjects()` button fallback from matching section header buttons or chat menu buttons, fixed parent-child ordering in `events.sort`, and updated `findSidebar()` to pick the outermost `<nav>` / `<aside>` container.

### What's New in v0.2.32

- **Fixed missing project tags under Recents on updated ChatGPT**: Expanded Chinese and English section-heading detection (including "最近聊天", "Recent chats", history/date groups, and more), added peer heading matching and isolated `#history` container fallback so Recents tags keep working across sidebar layout changes.
- **Dual-source project lookup & slugged URL normalization**: Added `/backend-api/conversations` `gizmo_id` fallback lookup and canonical `g-p-<hex>` ID normalization for slugged project URLs, improved `<aside>`/`<nav>` sidebar container detection, and shortened lookup cooldown for newly scrolled chats to 15s (stopping retries only on 401/403).

### What's New in v0.2.31

- **Optional folder tag visibility toggle**: Added a **Show tags in folders** option in the extension popup (off by default, showing tags only under Recents). Turning it on immediately displays and resolves project tags inside expanded project folders as well, synced live to open ChatGPT tabs.
- **UI craft polish**: Standardized 4px spacing and nested radii across the popup, floating dock, and project picker; removed decorative glows and colored shadows; unified all line icons to 16px / 1.5 stroke; and refined typography, contrast, and motion timing.

### What's New in v0.2.30

- **Fixed project discovery when moving chats on redesigned ChatGPT**: The project picker now combines sidebar DOM detection with the backend projects API (deduplicated automatically), ensuring all destination projects appear even when the sidebar layout changes or folders are collapsed. Menu button detection and move execution also include hover activation and API fallback.
- **Cleaner project tag placement**: Conversations inside expanded project folders no longer show redundant project tags; tags continue to appear under **Recents / Your chats** where project membership needs identification.

### What's New in v0.2.29

- **Dual-Mode UI & Dedicated Palettes**: Switch between **Retro** and **Modern** modes directly from the extension popup with instant sync to open ChatGPT tabs:
  - **Retro Mode (Unified Warm Paper layout)**: **Paper** (default, warm parchment / deep walnut + terracotta), **Retro Mac** (warm gray + classic navy blue), and **Amber** (warm amber / charcoal + amber glow).
  - **Modern Mode (Frosted Glass UI)**: **Mono** (default, native monochrome matching ChatGPT), **Tech Blue** (crisp Linear-style blue), and **Indigo** (subtle AI-inspired violet).
- **Full Light & Dark Theme Sync**: Automatically follows ChatGPT's active light/dark theme across the floating dock, project picker modal, checkboxes, tags, and toasts—replacing the legacy hardcoded green palette.
- **Refined Sidebar Selection & Project Tags**: Custom inline-SVG checkboxes (fixing disappearing checkmarks inside project folders), full-row selection highlight with accent bar, framed retro project tags in Retro mode, and soft pill tags in Modern mode.
- **Upgraded Floating Dock & Project Picker**: Minimalist SVG icons on all batch action buttons, command-palette style project picker with search icon, `ESC` badge, and color-matched project dots, plus animated toast notifications.
- **Live-Themed Popup**: The extension popup adapts in real time to your chosen mode and palette and remembers your last selected palette per mode.

### Features

- **Select chats in bulk**. Pick individual conversations or use **Select all unarchived** to include chats that haven’t loaded in the sidebar yet.
- **Archive or delete chats**. After you confirm deletion, selected chats disappear from the sidebar. If a deletion fails, the chat reappears and stays selected.
- **Organize with projects**. Move eligible chats visible in the sidebar into an existing project. Color-coded labels show project membership where it can be identified.
- **Export a chat list**. Save titles, links, and IDs as a JSON file. Message content is excluded.
- **Appearance & language settings**. Click the extension icon in your browser toolbar to switch between Retro / Modern styles, curated accent palettes, and English / Simplified Chinese. Your browser remembers your choices.

### Install

Chrome users can install directly from the [Chrome Web Store](https://chromewebstore.google.com/detail/gpt-batch-manager/helnomgghmpdbdpofklcpcidaijbceag). To install a local copy instead:

1. Download or clone this repository.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge and enable Developer mode.
3. Choose **Load unpacked** and select the folder containing `manifest.json`.
4. Open or refresh [ChatGPT](https://chatgpt.com/).

### Use

Click the GPT Batch Manager toolbar icon to switch interface mode (Retro / Modern), palette, and language (Simplified Chinese / English). Settings are saved locally and applied immediately to the active ChatGPT tab.

Select conversations in the sidebar, or click **全选未归档** (Select all unarchived), then choose **归档** (Archive), **移动** (Move), **导出** (Export), or **删除** (Delete). After clicking Move, choose a destination in the project picker; the whole batch uses that project. Deletion requires confirmation; keep the ChatGPT page open until the background result and any rollback appear. The select-all operation shows progress and can be cancelled with ×.

### Notes

Listing, deleting, archiving, moving, and resolving labels for collapsed projects rely on ChatGPT's undocumented web endpoints and may break when the site changes. If collapsed-project label lookup returns 401/403, the extension stops retrying on that page; Recents chats whose project cannot be inferred locally may have no label. Moving requires an identifiable destination project ID. Label lookup uses project names and conversation IDs, without requesting message content. Requests go only to the current ChatGPT site; the session token stays in page memory. Deletion cannot be undone, so test with a few expendable conversations first.

The extension uses your existing ChatGPT sign-in and requires no separate account. Conversation data is never sent to the developer’s servers. [Privacy Policy](PRIVACY.md)
