# 小红书潮（xiaohongshu-tide）v0.1.2

- 仓库：<https://github.com/Lh1314-China/xiaohongshu-tide>
- 状态：维护版 **0.1.2** · 2026-12-21（DSH 0.3.0-rc.4 兼容性复查——临时加载成功；只读探针 `xhs_me` 返回 `channelUp=false` 且无报错（未拉起浏览器，符合预期）；复查时保持禁用、不启用能力、不对外发内容；含上次发布后本地已过单测的后续改动；发布卫生清理）；接口验证状态见「接口台账」与「未验证清单」

把小红书接进 DSH：搜索、笔记详情、评论、博主资料、发现流、图文笔记 CDP 发布（默认干跑）、点赞/收藏/评论（默认关）、巡检历史墙/记忆/日记与月报归档、模型线路自动发现、风控熔断、总闸/静默时段与负责会话唤醒。

- 零 npm 依赖；纯 Node ESM + CDP；无 JSX、无构建、UTF-8 无 BOM
- 数据目录：`$DSH_HOME/xiaohongshu-tide/`（未设 `DSH_HOME` 则 `~/.dsh/xiaohongshu-tide/`），不进 npm 包目录
- 专用浏览器：独立 Edge/Chromium profile（`<dataDir>/edge-profile/`）+ 专用 CDP 调试端口（默认 **9343**，设置可改）
- 登录：面板「设置 → 账号 → 扫码登录」直接显示二维码（手机小红书或微信扫一扫，由使用者手动完成）；也可点「打开登录页」在专用 profile 里自行登录；cookie 探针 `web_session`（域 `xiaohongshu.com`）；不导入、不保存明文 cookie；**状态检查不拉起浏览器**
- 面板 7 个标签：历史 / 记忆 / 日记 / 发现 / 笔记流 / 发布 / 设置

## 安装

```powershell
dsh plugin --profile <你的 profile> add xiaohongshu-tide@latest
# 或从 GitHub
dsh plugin --profile <你的 profile> add github:Lh1314-China/xiaohongshu-tide
```

装完**重启 DSH**，左侧栏会出现「小红书潮」。要求 Node.js ≥ 22、DSH `>=0.3.0-rc.4 <0.5.0`（以 `package.json` 为准）；已在 0.3.0-rc.4 上临时加载成功，只读探针 `xhs_me` 返回 `channelUp=false` 且无报错（未拉起浏览器，符合预期）；复查时保持禁用、不对外发内容（2026-12-21）。

所有本地数据存在插件数据目录：默认 `$DSH_HOME/xiaohongshu-tide/`（未设 `DSH_HOME` 时为 `~/.dsh/xiaohongshu-tide/`），可在插件配置 `dataDir` 指定。**不放在 npm 包目录里**，升级或重装插件不会丢设置与登录 profile。

## 第一次使用（三步）

1. **扫码登录**：打开「小红书潮 → 设置 → 账号」，点「扫码登录」，专用 Edge 会打开小红书登录页，面板里直接显示二维码（过期会自动点刷新/重取），用手机小红书或微信扫一扫；登录态只保存在专用 profile。也可以点「打开登录页」在 Edge 窗口里自行登录。
2. **看内容**：搜索/发现/笔记/评论/博主由面板或 `xhs_*` 工具读取。优先走 Web API；若平台返回风控（300011）或签名不可用，会自动改用专用 Edge 页面 DOM 兜底（真实登录态已实测搜索/笔记/评论/博主/发现流）。`xhs_note` / `xhs_comments` 可选传 `xsecToken`（搜索/发现条目会带；不传时自动用最近搜索/发现缓存）。
3. **按需开开关**：自动巡检、互动、自动发布、模型智能、负责会话唤醒**默认全部关闭**；真实写需 `dry:false + confirm:true + allowWrites:true`，并过风控冷却/单飞锁/每日额度；干跑不开页面、不联网、不上传。

## 工具（12 个 `xhs_*`）

| 工具 | 说明 | 默认 |
|---|---|---|
| `xhs_search` | 搜索笔记 | DOM 兜底已实测；API 直连 unverified |
| `xhs_note` | 笔记详情 | DOM 兜底已实测；API 直连 unverified |
| `xhs_comments` | 笔记评论 | DOM 兜底已实测；API 直连 unverified |
| `xhs_user` | 博主资料与笔记列表 | DOM 兜底已实测；API 直连 unverified |
| `xhs_feed` | 发现/推荐流 | DOM 兜底已实测；API 直连 unverified |
| `xhs_me` | 当前登录态（cookie 探针，不回显 cookie 值） | 只探通道，不拉浏览器 |
| `xhs_post_image` | 图文笔记发布（2026-12-20 真机走通到提交成功/审核中：`submitted:true`、`calibrated:true`、`unverified:false`、`stage:'submitted-review'`；公开可见仍保守 `verified:false`） | 干跑默认开 |
| `xhs_like` | 点赞 | likeOn 默认关 |
| `xhs_fav` | 收藏 | favOn 默认关 |
| `xhs_comment` | 评论 | commentOn 默认关；CDP 评论输入/发送已真机校准（成功以评论区出现原文核对，可能遇平台安全验证拼图） |
| `xhs_inbox_pending` | 唤醒待处理事件 | — |
| `xhs_inbox_ack` | 确认待处理事件 | — |

工具 `parameters` 统一经 `lib/tools.js` 的 `toToolParameters()` 编译为标准 JSON Schema（`type:object / properties / required / additionalProperties:false`）；工具输出统一经 `losslessJson()`（递归去 undefined），保证可 JSON 往返。

## 路由（30 条 `/__xhs/*`）

| 路由 | 方法 | 说明 |
|---|---|---|
| `/__xhs/state` | GET | 面板整包（首屏只探端口，不拉浏览器） |
| `/__xhs/settings` | GET/POST | 设置读写；模型密钥只写不回显 |
| `/__xhs/login/status` | GET | 通道 + 登录态（通道未启动不拉起） |
| `/__xhs/login/start` | POST | 打开/复用小红书登录页并截取二维码 PNG（只读，不扫码不登录） |
| `/__xhs/login/poll` | POST | 轮询登录态 + 登录页是否还在（不截图） |
| `/__xhs/login/open` | POST | 在专用浏览器打开小红书登录页 `www.xiaohongshu.com/login`（拉起通道，兜底入口） |
| `/__xhs/login/check` | GET | 刷新登录状态（拉起通道） |
| `/__xhs/publish` | POST | 图文发布（dry 默认 true；真实需三重闸门） |
| `/__xhs/posts` | GET | 发布记录 |
| `/__xhs/search` | GET | 搜索（DOM 兜底已实测；API 直连 unverified） |
| `/__xhs/note` | GET | 笔记详情（DOM 兜底已实测；API 直连 unverified） |
| `/__xhs/comments` | GET | 评论（DOM 兜底已实测；API 直连 unverified） |
| `/__xhs/user` | GET | 博主（DOM 兜底已实测；API 直连 unverified） |
| `/__xhs/feed` | GET | 发现流（DOM 兜底已实测；API 直连 unverified） |
| `/__xhs/history` | GET | 历史墙数据 |
| `/__xhs/memory` | GET | 记忆 |
| `/__xhs/diary` | GET | 当天/指定日日记 |
| `/__xhs/diary/archive` | GET | 月报归档 |
| `/__xhs/runlog` | GET | 运行日志 |
| `/__xhs/risk` | GET | 风控状态 |
| `/__xhs/risk/clear` | POST | 解除冷却 |
| `/__xhs/patrol` | POST | 手动巡检一轮 |
| `/__xhs/wake` | GET/POST | 唤醒状态/设置 |
| `/__xhs/wake/test` | POST | 测试唤醒 |
| `/__xhs/model/status` | GET | 模型密钥/线路状态（无 key 原文） |
| `/__xhs/model/routes` | GET | 宿主线路发现结果 |
| `/__xhs/model/test` | POST | 测试模型（错误 redact） |
| `/__xhs/like` | POST | 点赞（开关默认关） |
| `/__xhs/fav` | POST | 收藏（开关默认关） |
| `/__xhs/comment` | POST | 评论（开关默认关） |

## 接口台账（面板与本文档同源）

| 接口 | 形态 | 分级 | 状态 |
|---|---|---|---|
| 搜索笔记 | `POST /api/sns/web/v1/search/notes` | 签名服务或 CDP 页内签名 | API 直连 **unverified**；DOM 兜底已实测 |
| 笔记详情 | `POST /api/sns/web/v1/feed` | 签名服务或 CDP 页内签名 | API 直连 **unverified**；DOM 兜底已实测 |
| 笔记评论 | `GET /api/sns/web/v2/comment/page` | 签名服务或 CDP 页内签名 | API 直连 **unverified**；DOM 兜底已实测 |
| 博主资料 | `GET /api/sns/web/v1/user/otherinfo` | 签名服务或 CDP 页内签名 | API 直连 **unverified**；DOM 兜底已实测 |
| 博主笔记列表 | `GET /api/sns/web/v1/user_posted` | 签名服务或 CDP 页内签名 | API 直连 **unverified**；DOM 兜底已实测 |
| 发现/推荐流 | `POST /api/sns/web/v1/homefeed` | 签名服务或 CDP 页内签名 | API 直连 **unverified**；DOM 兜底已实测 |
| 图文发布 | CDP `creator.xiaohongshu.com/publish/publish` | CDP | **verified**（2026-12-20 真机：点 `xhs-publish-btn` 右侧 0.62/0.66 坐标（实测 `643,771`）→ 立即跳转 `/publish/success`「发布成功 3 秒后将返回发布页 立即返回」；已真实提交 1 条图文（标题「夜里的风有点凉」，正文 48 字，1 张图）。成功页只代表提交成功/审核中，公开可见仍保守 `verified:false`，需人工核对） |
| 登录态探针 | CDP `Storage.getCookies`（`web_session`）+ 页面登录框检查 | CDP | 已实测（真实登录态） |

> 读工具：优先 Web API；若返回 300011（账号风控）或签名不可用，自动改用专用 Edge 页面 DOM 兜底（搜索/发现/笔记/评论/博主，真实登录态已实测）。API 直连的签名路径仍未打通，故 API 台账保持 unverified。

签名两条路径（直连均未实测）：

1. **外部签名服务**（可选）：设置 `signServiceUrl` 指向 xhs-api 兼容服务（`POST /sign`，入参 `{uri,data,a1,web_session}`，回参 `{x-s,x-t}`）。不装不影响其它功能。
2. **CDP 页内签名兜底**：在专用浏览器的 `www.xiaohongshu.com` 页面里调 `window._webmsxyw` 生成 `x-s/x-t` 后页内 fetch。

## 安全边界

- **浏览器可执行文件**：默认探测本机 Edge/Chromium；可用环境变量 `XHS_TIDE_BROWSER` 指定可执行路径（只应指向可信浏览器）。
- **专用 profile**：登录态只存在 `<dataDir>/edge-profile/`，不读取/导入其它浏览器 profile 或明文 cookie。
- **CDP 端口**：只监听回环 `127.0.0.1`（拉起参数显式 `--remote-debugging-address=127.0.0.1`）；CDP 协议本身**无鉴权**，同机进程可访问，且调试端口存在 DNS rebinding 风险——**不要把端口暴露到公网/局域网**，也不要用隧道/反代转发；端口被非浏览器进程占用（响应缺少 `Browser` 头）会明确拒绝。
- **模型与签名服务出站**：`modelBaseUrl` / `signServiceUrl` 只允许 `https://`，拒绝 URL 内用户名/密码、`localhost`/`.local`/`.internal` 主机名、回环/私网/链路本地字面 IP（IPv4 与 IPv6）；并对每个域名做 **DNS 解析校验**（A/AAAA 全部解析结果，任一命中本机/内网/回环/链路本地/组播即拒绝；解析失败也拒绝）；`fetch` 一律 `redirect: 'error'` 不跟随跳转，响应体有字节上限（模型 2MB、只读 HTTP 4MB）。注意：校验与 `fetch` 内部解析之间仍有极短的 DNS 重绑定窗口，生产环境建议配合出站防火墙/代理兜底。
- **发布图片**：只允许 `dataDir` 或 `settings.imageRoots`（默认空数组）内的普通文件；拒绝符号链接/目录；校验文件头魔数（JPEG/PNG/GIF/WEBP/BMP/AVIF）；单张 ≤20MB；错误不回显完整路径。工具与面板 `/__xhs/publish` 走同一校验。平台上传入口 accept 仅 `.jpg/.jpeg/.png/.webp`（真机只读 DOM），真实发布前预检格式，不符在打开页面前拒绝。
- **本地密钥**：`model-secret.json` 以 `0600` 权限原子写入（临时文件 + rename；Windows 上尽量 chmod，不报错）；状态与错误一律脱敏，不回显 key。
- **总闸语义**：`autoPaused` 只暂停自动巡检/唤醒投递（手动巡检入口同样受总闸约束），**不拦手动写**（手动发布/互动仍受三重闸门、风控冷却与每日额度约束，有意设计）。

## 写闸门（发布/互动共用）

1. `dry` 默认 true（干跑：只做本地校验，不打开页面、不上传图片、不点发布、不联网写）
2. 真实写：`dry:false` + `confirm:true`（面板「我确认」勾选）
3. 面板「写总闸」`allowWrites:true`
4. 风控冷却中拒写（**不联网**）；单飞锁（并发 409）；每日额度（`postPerDay` / `likePerDay` / `favPerDay` / `commentPerDay`，0=不限）
5. 自动任务（巡检自动动作）另需 `allowWrites===true && dryRunDefault===false` 才真写，否则只记录拟执行
6. 失败如实报错并记 `posts.json`（带 error 摘要），不写假成功

## 发布细节（2026-12-20 真机走通到提交成功/审核中；公开可见未验证）

- 必须 **fresh 标签页**：旧页 SPA 会僵（setFiles 后上传不触发），发布前关同域旧页
- 发布页默认落在「上传视频」tab：`creator.xiaohongshu.com/publish/publish` 有 `.creator-tab`（上传视频/上传图文/写长文/发播客，含隐藏重复节点）；用 `clickVisibleText` 找**可见且在视口内**的「上传图文」tab，按 rect 真鼠标点；切换后 URL 带 `?from=tab_switch`
- 图文上传入口（真机只读 DOM）：`input.upload-input[type=file][multiple][accept=".jpg,.jpeg,.png,.webp"]`（隐藏，0×0）+ 可见按钮「上传图片」`button.upload-button`；页面提示图片 ≤32MB、不支持 gif/live（插件仍限单张 ≤20MB，且真实发布前只接受 jpg/jpeg/png/webp）
- 图片 1–18 张（本地路径，`DOM.setFileInputFiles` 三路降级，优先选 accept 含图片的 input；多图要求入口带 `multiple`）；必须是 `dataDir` 或 `settings.imageRoots` 下的普通文件（lstat 拒绝符号链接/目录、realpath 白名单、魔数校验、单张 ≤20MB）；`validateNotePost` 只做标题/正文/扩展名的纯文本校验，文件系统校验由 `validateImageFiles` 在打开页面前完成
- 标题 ≤20 字、正文必填 ≤1000 字，超长/正文空直接报错，**不静默截断**
- 上传后等编辑器最长 60 秒（标题输入框 `input[placeholder*="填写标题"]` 等候选 / 正文 `.tiptap.ProseMirror` 等 contenteditable 候选）；填标题后回读核对，正文注入后回读长度
- **视口滚动（2026-12-20 r3 真机）**：上传后发布页可能用**内部滚动容器**把标题/正文滚到视口上方（实测标题 rect `[246,-283,500,24]`、正文 `[246,-239,632,140]`，`window.scrollY` 仍为 0）。诊断区分「DOM 存在」与「不存在」：`titleSel/editorSel` 仍只取视口内可见者（保持旧语义），新增 `titleFound/titleVisible/titleInViewport/titleRect/titleCandidate`、`editorFound/editorVisible/editorInViewport/editorRect/editorCandidate`、`scrollY`；已渲染但在视口外也算编辑器已出现。填标题/正文前若目标不在视口：先 `scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})` → 等约 180ms → 重新读取诊断/rect 校验再填；滚动标题后编辑器位置会变，填正文前重新读取诊断并按需再次滚动。`fillInput`/`insertRichText` 原语自身也会在写入前确保目标在视口内（滚动无效则报错带 rect/viewport/scrollY，不写入）。滚动后仍不可见分别报 `ERR_TITLE_OFFSCREEN` / `ERR_BODY_EDITOR_OFFSCREEN`（带 rect 与 scroll 结果），DOM 真缺失仍报 `ERR_TITLE_INPUT_MISSING` / `ERR_BODY_EDITOR_MISSING`
- 发布键是自定义元素 `xhs-publish-btn`（候选 `.publishBtn`/`.publish-btn`）：内部 closed shadow 左侧是「暂存离开」、右侧是红色「发布」按钮，**host 中心落在空白/非发布区**；点之前轮询检查可见且非 disabled（`disabled`/`aria-disabled`/`.disabled`），点击时先滚动进视口（`behavior:'instant'`），再按纯函数 `publishButtonPoint(selector, rect)` 取 `rect.x + rect.width*0.62`、`rect.y + rect.height*0.66` 真鼠标点右侧红色「发布」（实测 rect `[222,712,680,90]` → 约 `643,771`，立即跳转 `/publish/success`）；其他候选 `.publishBtn`/`.publish-btn` 仍按中心点。找不到/不可见/disabled/不在视口/坐标越界分别报 `ERR_PUBLISH_BUTTON_MISSING`/`_INVISIBLE`/`_DISABLED`/`_OFFSCREEN`/`_OUT_OF_BOUNDS`/`_RECT`，不点错区域；日志与返回记录 `clickPoint`、`publishRect`
- 成功判据：URL `/publish/success`、`published=true`，或页面文案「发布成功/笔记已发布/发布完成/提交成功」（`successVia` 标明判据）；点击后也会识别风控/安全验证/发布失败提示
- 失败一律带诊断抛错（自定义 `PublishError.code`）：`ERR_LOGIN_WALL`（登录拦截）、`ERR_RISK_WALL`（风控/安全验证）、`ERR_PAGE_NOT_READY`、`ERR_TAB_NOT_FOUND`、`ERR_UPLOAD_ENTRY_MISSING`、`ERR_UPLOAD_FAILED`、`ERR_EDITOR_TIMEOUT`、`ERR_TITLE_INPUT_MISSING`、`ERR_TITLE_OFFSCREEN`、`ERR_TITLE_NOT_FILLED`、`ERR_BODY_EDITOR_MISSING`、`ERR_BODY_EDITOR_OFFSCREEN`、`ERR_BODY_NOT_FILLED`、`ERR_PUBLISH_BUTTON_MISSING`、`ERR_PUBLISH_BUTTON_INVISIBLE`、`ERR_PUBLISH_BUTTON_DISABLED`、`ERR_PUBLISH_BUTTON_OFFSCREEN`、`ERR_PUBLISH_BUTTON_OUT_OF_BOUNDS`、`ERR_PUBLISH_BUTTON_RECT`、`ERR_PUBLISH_CLICK_FAILED`、`ERR_PUBLISH_FAILED_TEXT`、`ERR_SUCCESS_TIMEOUT`、`ERR_UNSUPPORTED_IMAGE_FORMAT`；诊断含 url/tabs/fileInput/titleSel/titleFound/titleInViewport/titleRect/editorSel/editorFound/editorInViewport/editorRect/scrollY/publish(含 rect/offscreen)/flags/页面文案摘要，点击失败带 host rect 与点击点
- 状态语义：`PUBLISH_STATUS='verified'`、`PUBLISH_IMAGE_CALIBRATED=true` 指**真实提交成功已真机校准**；成功页 `/publish/success`（「发布成功 3 秒后将返回发布页」）只是**审核中**，不等于公开可见。成功返回 `ok:true, dry:false, verified:false（公开可见保守）, unverified:false, calibrated:true, submitted:true, publicVisible:false, stage:'submitted-review', successVia, clickPoint, publishRect`，提示去笔记管理页或账号主页人工核对；干跑返回 `submitted:false, unverified:true`
- 视频笔记：**未接入**（`not-implemented`），没有占位工具冒充可用

## 巡检 / 记忆 / 日记

- 关键词挑笔记（空则发现流）；判重、每轮/每天额度；挑中记历史 + 记忆
- 日记 `out/<YYYY-MM-DD>.md`（每轮重写幂等）；月报 `digest/<YYYY-MM>.md`（按天分节，同日替换）
- 模型智能（默认关）：smartPick 挑选 / smartDiary 日记 / valueNote 价值判断；失败回退模板并如实标注
- 巡检是只读 + 本地落盘，不做任何平台写操作

## 负责会话唤醒

- `wakeOn` 默认关；`wakeSessionId`（`session-...` 格式校验）；`wakeTypes` 只有 `publish`（发布结果）与 `patrol`（巡检新发现）——评论/通知源在小红书不可达，未接入
- `wakeMinGapSec` / `wakeMaxPerHour` / `wakePaused`（只暂停投递，不停采集入队）；受 `autoPaused` / `quietHours` 约束
- 投递成功才推进队列；会话忙跳过不丢；无 `sessionController` 记 409 明确错误

## 模型线路

- `auto`：DSH profile `cordis.patch.yml` 线路发现（支持 `- insert:` 包装、`- id:` 列表、`agent-default-model`、`llm-pi-ai providers` 映射/列表；坏 YAML 不崩，错误进 errors）→ 宿主默认直连 → 发现线路 → qwen/zhipu 预设 → 明确错误
- 账号登录线路只展示不冒充直连；本地密钥（`model-secret.json`）绑定 provider，`auto` 下不接受手填/未绑定密钥；状态与错误一律脱敏（不回显 key/cookie）
- 环境变量：`QWEN_DASHSCOPE_API_KEY` / `ZHIPU_API_KEY`（`~/.dsh/.env`）
- 自定义线路 `modelBaseUrl` 仅允许 `https://` 公网地址（见「安全边界」），不接受带凭据/内网/回环地址

## 风控熔断

识别 `418 / 429 / 561`、验证码/滑块/频繁/账号异常等信号后自动冷却（默认 30 分钟，可调），冷却期内写操作直接拒绝且不联网；误触发可面板手动解除。检测是启发式，不保证覆盖所有形态。

## 数据文件（全部在 dataDir，带上限与坏行容错）

`settings.json`（含 `imageRoots` 图片白名单目录）、`history.json`（2000）、`memory.jsonl`（500）、`out/<date>.md`、`digest/<YYYY-MM>.md`、`posts.json`（200）、`run-log.jsonl`（200）、`inbox-pending.json`（200）、`wake.json`、`wake-log.jsonl`（200）、`risk-state.json`、`risk-log.jsonl`（200）、`model-secret.json`（0600，只写不回显）、`login-state.json`、`shots/`（截图仅允许写此处）、`edge-profile/`（专用浏览器 profile）

## 本地测试怎么跑

```bash
cd xiaohongshu-tide
node --test test/        # 全部测试（假 fetch / 假 CDP / 临时目录，不联网、不登录）
node --check index.js && node --check client.js && for f in lib/*.js; do node --check "$f"; done
# Windows PowerShell 可一次检查全部 JS：
Get-ChildItem index.js,client.js,lib\*.js | ForEach-Object { node --check $_.FullName }
```

测试结果（本机执行）：`node --test` 155 项全部通过、0 失败（Node v26；含假 CDP/deps 覆盖发布成功 1 张/多张图/三种成功判据、`xhs-publish-btn` 右侧 0.62/0.66 点击坐标纯函数、中心点不算成功、滚动进视口/越界/不可见/disabled 诊断，2026-12-20 r3 标题/编辑器在视口上方 y=-283/-239 自动 scrollIntoView 后成功填写并发布、scroll 无效报 `ERR_TITLE_OFFSCREEN`/`ERR_BODY_EDITOR_OFFSCREEN` 带 rect/scroll 诊断、诊断区分 `titleFound`/`titleInViewport`/`titleRect` 与不存在、`ensureInViewport`/`fillInput`/`insertRichText` 视口守卫，以及登录拦截、入口缺失、按钮禁用/缺失、风控、超时等失败诊断）。

## 未验证清单（如实声明，未实测不许当已验证）

1. **Web API 直连**（搜索/笔记/评论/博主/发现流）：需要 x-s/x-t 签名，真实账号请求被平台 300011 风控拦；外部签名服务未部署、直连路径未打通。读工具现走专用 Edge 页面 DOM 兜底，已实测（真实登录态，2026-12-20）
2. **DOM 兜底依赖页面结构**：搜索/发现/笔记/评论/博主已实测；页面改版可能失效（失败会如实报错）。视频笔记能读正文/评论/赞藏评，直链视频地址页面未暴露
3. **图文真实发布**：2026-12-20 真机已走通到提交成功（点 `xhs-publish-btn` 右侧 0.62/0.66 坐标 → 跳转 `/publish/success`「发布成功」；台账 `publish/cdp` 与 `PUBLISH_STATUS` 为 `verified`，指提交成功已真机校准）；但成功页只是审核中，**不等于公开可见**，成功返回仍保守 `verified:false`（`submitted:true`、`calibrated:true`、`unverified:false`），需人工核对；真机记录见 `reports/goose-fix-xhs-publish-20261220.md` 与 `reports/goose-fix-xhs-publish-r2-20261220.md`；r3 内部滚动容器视口外标题/正文自动滚动修正见 `reports/goose-fix-xhs-publish-r3-20261220.md`（工作区 reports）
4. **审核中判定**：成功页不等于公开可见，需人工去笔记管理页核对
5. **互动（点赞/收藏/评论）**：评论输入/发送已真机校准（`#content-textarea`、`.engage-bar button.btn.submit`；成功要求评论区出现原文；平台可能弹滑块安全验证，此时如实停手不绕）；点赞/收藏选择器仍未校准，找不到按钮会如实报错
6. **登录**：面板扫码/打开登录页与登录态探针已实测（含「cookie 存在但页面仍显示登录框」的误报防护）；in→out 跳变逻辑仅单测
7. **唤醒真机投递**（sessionController.prompt）、**模型真机线路**：仅假实现覆盖
8. **外部签名服务**（xhs-api）：未部署未连接
9. **Edge 拉起（ensureChannel）**：已实测（专用 Edge 启动/端口 9343/登录页/二维码截取）；Windows 下验证，macOS/Linux 仅候选路径

## 局限

- 页面选择器随平台改版可能失效；失败会如实报错
- 小红书风控较严，请保持默认限速（读 20/分、写 3/分）与额度；账号 300011 时 API 不可用，只能走页面兜底
- 读工具并发调用共用同一个专用 Edge 页面，可能互相抢页面（串行调用最稳）
- 视频笔记暂无直链视频/封面兜底可能为空（`og:image` 占位图已过滤）
- 本插件不碰微博/知乎/B站等其它平台域名与凭据

---

## 对外发声口径（默认关；本机已禁用/暂停）

模型生成的对外文本（回复 / 评论 / 发帖 / 私信等，**默认全部关闭**；本机复查时插件保持禁用、能力暂停）按 2026-12-20 定下的口径：**不主动披露是 AI（有人直接问再如实说）**；以第一人称的真实感受和口吻，像普通人随手写的，简单、短、口语、有具体反应；不用 AI 腔（不写「首先/其次/总之」、总结升华、客套空夸、排比）。该口径写在 `lib/guard.js` / `lib/inbox.js` 的模型提示里；不认同的话把所有自动 / 回复 / 发布开关保持关闭即可。
