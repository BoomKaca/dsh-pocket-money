# 零花钱技术详情 · dsh-pocket-money

[简体中文](DETAIL.zh.md) · [English](DETAIL.md)

返回使用说明：[README](../README.md) · [English README](../README.en.md)

本文补充 README 省略的实现细节：架构边界、品牌槽位、面板交互、刷新与缓存、计价、配置和网络安全。所有金额均为估算值，最终以 DeepSeek 官方账单为准。

## 范围与架构

- 插件由 Host 与浏览器 Client 组成：Host 入口是 `index.js`，纯逻辑在 `lib/`；Client 入口是 `client.js`。测试位于 `test/`。
- Host 负责 DSH DeepSeek 账号服务、Platform 会话、模型接口余额、官方价格页与节假日、会话日志读取、磁盘缓存，以及两个本地 HTTP 路由。浏览器只接收清洗后的金额、标签、模型名、时间与错误码。
- Client 负责 React 渲染、DSH 插槽注册、本地预览/固定状态和 `localStorage` 来源偏好。它不访问凭据，也不直接读取会话日志。
- 项目为 ESM，无构建步骤、无运行时 npm 依赖；DSH 不执行 `npm install` 也能加载本地目录中的插件。

## 品牌行、叠层与窄轨

- 官方侧栏品牌行本身是「新会话」按钮，且整块带 `aria-hidden`。插件在 `sidebar.brand.name` 槽位（priority `-2`）渲染官方 `BrandWordmark` 和一个零宽定位锚点；真正可交互的呼吸灯与余额由 `shell.overlay` 中的按钮覆盖在锚点右侧。这样点击余额不会误触「新会话」，同时保留键盘和读屏可达性。
- 品牌行位置由锚点的 `getBoundingClientRect()` 得出（`left = rect.right`、`top = rect.top + 1`），并用 ResizeObserver 与窗口 resize 重新测量。
- `sidebar.footer.action` 中的 LayoutBridge 发布侧栏是否处于宽栏状态。触发器模式为：有锚点时为品牌行模式；无锚点且侧栏折叠时为窄轨模式；其余情况不渲染。侧栏折叠时品牌行隐藏，插件在左下角显示 24px 的可点击按钮（只有呼吸灯，仍带完整无障碍标签），悬停预览和点击固定都打开同一个面板。
- 触发器有 `aria-haspopup="dialog"`、`aria-expanded` 和随来源/余额更新的 `aria-label`；焦点样式使用 DSH 主题令牌。`prefers-reduced-motion: reduce` 时关闭呼吸灯脉冲动画。
- 面板、按钮和弹层的样式统一使用 `pm-` 前缀；颜色、圆角、阴影、字号、滚动条和强调色使用 DSH 的 `--dsw-*` / `--dsh-*` 主题变量，避免与 DSH 或其他插件的类名或浅深色主题冲突。峰谷呼吸灯固定使用橙色（峰时）和绿色（谷时）传达状态；余额颜色则基于主题令牌用 `color-mix` 渐变。
- 如果当前 DSH 不提供 `BrandWordmark` 导出，插件不注册 `sidebar.brand.name` 槽位，宽栏时不会注入品牌行触发器；侧栏折叠时窄轨按钮仍可能出现。该槽位是单槽位，其他插件同时占用时会互相覆盖。

## 面板交互与刷新时序

- 悬停（`mouseenter`）打开预览并记录指针位置；指针移动时预览在触发区域内跟随。面板定位在指针右下方 12px 处，并在视口边缘翻转或夹紧；宽度上限 360px，高度按内容与视口限制在 160–430px。
- 移出触发区域后延迟 220ms 关闭预览；如果指针进入面板，则取消关闭并保持预览。点击触发器切换为固定状态；固定后移出触发区域不关闭。再次点击触发器、点击面板外或按 `Esc` 关闭。面板内的 `pointerdown` 不会误触发外部点击关闭。
- 键盘激活时没有指针坐标，面板回退到触发器旁定位。面板使用 `role="dialog"` 与本地化 `aria-label`；账号来源菜单使用 `menu` / `menuitemradio` 语义。
- 呼吸灯倒计时每 15 秒根据当前时间、规则和节假日重算，不发起网络请求。
- 余额/用量：Client 首次加载，窗口聚焦或重新可见时刷新，并在可见状态下按 `pollMs`（默认 60 秒）轮询。悬停预览或点击打开面板时，若状态超过 15 秒则请求强制刷新。
- Host 对余额、用量分别应用 `balanceCacheMs`（默认 30 秒）和 `usageCacheMs`（默认 60 秒）；存在旧值时还会应用 `forceMinGapMs`（默认 4 秒）避免上游被快速重复请求。Client 的刷新请求仍可能得到 Host 短缓存中的值。
- 会话花费组件跟随当前会话的 `tokenUsage` 投影变化，首次请求后还会在约 2.5 秒和 9 秒再补一次会话花费与状态刷新（用于等待结算和用量更新）。
- 规则和日历在启动时同步；Host 定时器以 `min(30 分钟, rulesRefreshMs, calendarRefreshMs)` 唤醒，并按各自的间隔（默认 6 小时）刷新。规则刷新失败时下次唤醒即重试；当前年份日历缺失时每次唤醒都会尝试补齐。峰谷倒计时只依赖已加载的规则/日历，不等待网络。

## 余额、用量与会话花费

### 余额

- DeepSeek 账号来源通过 DSH 的 `deepseekAccount` 服务读取余额；模型接口来源通过 `apiKeyRefs` 指定的 DSH 凭据读取，并请求 `https://api.deepseek.com/user/balance`。凭据只在 Host 内存中使用，不写入页面或缓存。
- 余额响应被规范化为状态、合计、充值余额、赠金余额、币种、最近更新时间和过期标记；多币种钱包时保留钱包列表。失败时如果存在上次成功值，会保留金额并标记 `stale`；页面显示不可用或「显示上次获取的余额」提示。
- 账号服务的充值链接只接受 HTTPS 且不含内嵌凭据；链接缺失或非法时不渲染充值入口。点击充值才打开官方页面，新标签带 `noopener noreferrer` 和 `no-referrer`。

### 今日 / 本月用量

- 使用 DSH 已登录账号的 Platform 会话在 Host 请求官方用量接口；接口地址由 Platform 会话的 origin 决定，附加 `/api/v0/usage/by_api_key/amount` 和北京时间时区。Platform Token 只在请求头中使用，不下发到浏览器。
- 今日和本月范围按北京时间自然日计算；本月按日汇总并沿用每小时的峰谷价，避免官方跨天日桶在峰谷计价下失真。已完成日期的结果缓存在 Host 内存中，规则或日历版本变化或 Host 重启后清空。
- 失败时返回清洗后的错误码（如未登录、会话过期、不可用）。跨零点的旧值不会被拿来冒充今天，也不会在「本月」中重复计入昨天；回退只在同一个北京时间自然日和同一个规则版本内有效。
- 已登录但未配置账号时，余额来源可能不存在；仅配置 API Key 时余额可用，但用量接口仍依赖 DeepSeek 账号会话。

### 会话花费

- 会话花费读取 `~/.dsh/sessions` 下的 `session.v4.jsonl.zstd` 日志，解析用量事件中的 token 数、模型和时间；不解压到临时文件，也不把对话正文用于展示或上传。
- sessionId 只作为不透明标签接受；解析后的日志路径经 `realpath` 后必须仍位于真实 sessions 根目录内，目录联接或符号链接逃逸会被拒绝。session 路径缓存与花费缓存都有条目上限。
- 费用按内置模型价格表与事件时间的峰/谷规则计算。浏览器收到每轮汇总、总花费、是否部分未定价和未知模型名。
- 客户端在 sessionId 变化时立即清空旧会话的花费、错误、过期标记并关闭弹窗；同一会话请求失败时保留上次成功值并标记为过期，显示「显示上次获取的会话花费」。因此切换会话不会短暂显示上一会话的金额。弹窗内部点击不会关闭，外部 `pointerdown` 或 `Esc` 会关闭。
- 价格表（CNY / 百万 tokens，谷时 / 峰时）：

| 模型分组 | 缓存命中 | 缓存未命中 | 输出 |
| --- | --- | --- | --- |
| `deepseek-flash`（含多个 flash 别名） | 0.02 / 0.04 | 1 / 2 | 4 / 8 |
| `deepseek-v4-pro` | 0.15 / 0.30 | 4.5 / 9 | 13.5 / 27 |

- 价格表在 `lib/rules.js` 中，最近一次按 2026-12-29 官方价格页核对。后台只自动同步峰时窗口，不自动更新模型价格；未定价模型不会被静默按 0 计费，而会标记为未定价。首次安装前的历史会话也会计入，因为统计来自会话日志。

## 配置参考（高级）

所有键都在 `config` 下；数值经 `numberOr` 限制在给定范围，非法 URL 回退默认值或空值。常用配置表在 README，这里列出全部实现支持的键：

| 配置项 | 默认值 | 取值范围 | 说明 |
| --- | --- | --- | --- |
| `pollMs` | `60000` | `10000`–`3600000`（毫秒） | Client 可见时的余额/用量轮询间隔。 |
| `balanceCacheMs` | `30000` | `1000`–`3600000`（毫秒） | Host 余额缓存时间。 |
| `usageCacheMs` | `60000` | `5000`–`3600000`（毫秒） | Host Platform 用量缓存时间。 |
| `forceMinGapMs` | `4000` | `0`–`60000`（毫秒） | 存在旧值时，两次上游刷新尝试的最小间隔；`0` 关闭这层额外节流。 |
| `rulesRefreshMs` | `21600000` | `60000`–`604800000`（毫秒） | 峰时规则刷新间隔，默认 6 小时。 |
| `calendarRefreshMs` | `21600000` | `60000`–`604800000`（毫秒） | 节假日日历刷新间隔，默认 6 小时。 |
| `rulesPageUrl` | `https://api-docs.deepseek.com/zh-cn/quick_start/pricing/` | 无内嵌凭据的 http(s) URL | 用于解析峰时窗口的官方价格页；非法值回退默认 URL。 |
| `rulesUrl` | 空 | 公开、无内嵌凭据的 http(s) JSON URL | 可选规则 JSON；优先于价格页，失败时回退价格页；非法值回退为空。 |
| `apiKeyRefs` | `['DEEPSEEK_API_KEY']` | 字符串数组，最多 16 个，每个 1–128 字符 | DSH 凭据引用名；空数组禁用所有 API Key 余额来源；控制字符会被过滤，重复项去重。 |
| `colorBase` | `10` | `0.5`–`100000` | 余额颜色渐变基准金额（与余额同币种单位）。 |
| `colorStep` | `0.5` | `0.1`–`10000` | 余额颜色渐变步长。 |
| `maxSessionCache` | `32` | `1`–`200` | Host 内存中保留的会话花费结果条数；session 路径缓存上限为 `max(64, 8 × maxSessionCache)`。 |

## 网络与安全边界

- **路由**：`/dsh-pocket-money/api/state` 和 `/dsh-pocket-money/api/session` 由 DSH `webServer` 注册，`auth: 'required'`；只接受 GET（其他方法返回 405 并带 `Allow: GET`），并要求 `x-dsh-pocket-money-client: web`（缺失时返回 403）。未注册 CORS 响应头。
- **响应头**：JSON 响应带 `cache-control: no-store`、`pragma: no-cache`、`cross-origin-resource-policy: same-origin`、`referrer-policy: no-referrer`、`x-frame-options: DENY`、`x-permitted-cross-domain-policies: none`、`x-content-type-options: nosniff` 和精确的 `content-length`。
- **固定 HTTPS 目标**：使用凭据的余额/Platform 请求使用 HTTPS 与 `redirect: 'error'`；API Key 余额请求超时 12 秒，Platform 用量请求超时 15 秒；响应体分别限制为 64 KB 和 4 MB。Top-up URL 来自 DSH 账号状态并通过 HTTPS/凭据检查。
- **公开数据请求**：节假日依次尝试三个 `holiday-cn` 镜像（fastly.jsdelivr.net、cdn.jsdelivr.net、raw.githubusercontent.com），单请求超时 12 秒、响应体上限 512 KB；规则 JSON 超时 12 秒、上限 256 KB；官方价格页超时 15 秒、上限 2 MB。这些请求可以跟随重定向，但不携带凭据，并对解压后的响应按字节限流。
- **规则和日历形状**：模型/节假日条目数、会话/缓存条数、未知模型标签长度都有上限；异常 JSON 形状直接忽略或失败，不会无限计算。
- **磁盘缓存**：只写 `~/.dsh/dsh-pocket-money/cache.json`，内容是公开的规则、日历和更新时间；目录按 0700、文件按 0600 创建；使用进程 PID 和随机后缀的唯一临时文件，写入后原子替换；读取前检查文件大小上限（2 MB）。缓存写入失败时保留内存中的实时值。
- **不持久化敏感数据**：API Key、Platform Token、账号标识、原始用量响应、对话正文和会话花费不会写入磁盘缓存；插件不写遥测，不保存密钥。
- **本地偏好**：只有 `dsh-pocket-money/source`（当前余额来源 ID）保存在渲染器 `localStorage`；不含密钥。删除缓存目录或卸载插件不会自动清除该偏好。

## 已知实现约束

- DSH 当前只支持一个 DeepSeek 账号；多个 `apiKeyRefs` 可同时作为余额来源，但真实多账号环境未端到端验证。
- 今日/本月用量依赖 Platform 账号会话；仅 API Key 时只有余额来源。
- 模型价格表是静态的；峰时窗口在线刷新，但调价需要更新 `lib/rules.js` 并重载插件。金额始终是估算值。
- 已完成日期的用量缓存只在 Host 内存中；Platform 延迟结算时需要重启 DSH 才能重新获取。
- 会话花费是估算值，且包含插件首次安装前该会话已有的用量。
- 品牌行依赖官方 `BrandWordmark` 导出和单槽位；DSH 大版本升级后该导出或插槽可能变化。窄轨按钮与品牌行的显示条件见上文。
- 已在 Windows 11 + DSH 0.4.0-rc.1 验证；其他平台、DSH 版本和独立浏览器未验证。

安全报告方式和公开仓库注意事项见 [SECURITY.md](../SECURITY.md)。
