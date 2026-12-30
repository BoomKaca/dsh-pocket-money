# 零花钱 · dsh-pocket-money

把「余额」「峰谷时段」和「本次对话花费」放到一处的个人 DSH 插件。

- **侧栏品牌行**：在 `deepseek HARNESS` 品牌文字右侧显示峰谷呼吸灯（谷时绿、峰时橙）和最新余额，灯在前、金额紧跟，间距收紧到 4px。该位置是旧 `dsh-peak-light` 原先占用的 `sidebar.brand.name`，旧插件现已卸载。由于官方品牌行本身是「新会话」按钮且整块 `aria-hidden`，品牌槽位里只渲染官方 `BrandWordmark` 和定位锚点；真正可交互的灯与余额由 `shell.overlay` 的按钮覆盖在锚点右侧，避免点击误开新会话，并保留键盘 / 读屏可达性。
- **统一组合面板**：点击呼吸灯或余额都打开同一个面板；鼠标移到触发区域先预览，预览窗贴着鼠标并在触发区域内跟随，移开自动收起；点击后固定在当前位置，方便在面板内操作。再次点击触发按钮、点击面板外或按 `Esc` 关闭。键盘激活时回退到触发按钮旁定位。
- **面板内容**：账号标题行带下拉箭头，点击展开来源菜单切换当前账号 / 模型接口；右上角「充值」在新标签打开官方充值页；下方依次是峰谷状态、独立一行的切换倒计时、精简成单行的规则文案、余额合计与充值 / 赠金拆分、今日 / 本月 DeepSeek 全平台用量估算；底部左侧标注「估算值，以账单为准」，右侧显示更新时间。桌面上面板宽约 360px，窄屏会在视口内自动收窄；状态、倒计时、规则、标题与估算提示使用单行省略，避免半句折行。
- **余额配色**：默认 ¥10 以内每降 ¥0.5 变白一档，降至 ¥0 时为当主题的强调端色；深色主题渐变到白，浅色主题渐变到深色。字体加粗，未低于基准金额时使用柔和的次要文字色，不使用红黄告警色。
- **本次对话花费**：仍在输入框下方原生统计栏的末尾追加「硬币图标 + 估算金额」，没有随余额一起移动。硬币图标放大到与原生统计栏图标相近的 14px，`≈`、金额和图标在同一条水平线上；点击弹出原生风格的分轮明细。默认不显示「本次对话」这类文字标签。
- **窄轨呼吸灯**：侧栏折叠成窄轨时，品牌行隐藏，呼吸灯改为左下角的 24px 可点击按钮，仍然可以悬停预览或点击打开同一个组合面板；展开后恢复「灯 + 余额」。
- **峰谷 / 节假日在线更新**：内置 2025–2027 年日历，并在后台从公开的 `holiday-cn` 数据源刷新；峰时规则在后台从 DeepSeek 官方价格页同步，也可用 `rulesUrl` 指向一份公开规则 JSON。

> 当前版本 `0.2.0`（`private: true`，不发布到 npm）。源码在 [BoomKaca/dsh-pocket-money](https://github.com/BoomKaca/dsh-pocket-money)，安装包见 [Releases](https://github.com/BoomKaca/dsh-pocket-money/releases)。

## 数据与安全

- 余额：DeepSeek 账号走 DSH 官方 `deepseekAccount.getBalance()`；模型接口（API Key）走 `DEEPSEEK_API_KEY` 的只读余额接口。账号登录与密钥都只在 Host 进程里使用，不下发到浏览器。
- 今日 / 本月用量：用已登录账号的 Platform 会话在 Host 请求官方全平台用量，按当时峰谷价与官方价目估算金额；月度按日逐小时汇总（已完成日期会在内存缓存），避免官方接口跨天只给日桶导致峰谷计价失真；不返回原始账号资料、Token、邮箱或手机号。失败时的旧值回退只允许用于同一个北京时间自然日 / 同一个规则版本，跨零点不会把昨天冒充今天或把昨天在「本月」里重复计入。
- 充值链接：Host 从官方 `deepseekAccount.getState().links.topUpUrl` 读取，只接受无内嵌凭据的 HTTPS 地址，浏览器不硬编码外部地址；只有用户点击「充值」才会打开官方页面，新标签带 `noopener noreferrer` 与 `no-referrer`。
- 会话花费：只读取本机 `~/.dsh/sessions/**/session.v4.jsonl.zstd` 的用量事件，按每轮实际模型与时间计价；不读取文本内容用于展示。
- 浏览器只收到清洗后的金额、标签、时间、模型名与错误码。插件自己的两个本地接口都要求 DSH 宿主鉴权（`auth: 'required'`），且仅接受 GET 并强制要求同源插件请求头 `x-dsh-pocket-money-client: web`，因此 HTML 表单、图片等跨站简单请求无法触发。响应统一带 `no-store`、`nosniff`、`DENY`、`no-referrer`、`same-origin` 资源策略且不开启 CORS。
- 读取凭据的 DeepSeek 余额 / Platform 用量请求固定 HTTPS 目标、`redirect: 'error'`，只在 Host 内存中使用 Token / API Key。源码与集成测试均验证响应和缓存中不出现 Token、API Key、内嵌账号密码或会话正文。
- 会话日志：sessionId 只接受不含路径的不透明标识；日志路径经 `realpath` 后必须仍位于 `~/.dsh/sessions` 真实根目录内，阻止符号链接逃逸；路径缓存有限额，花费缓存按文件大小 / 修改时间 / 规则版本复用。
- 远程响应：节假日、规则 JSON、官方价格页、Platform 用量、API 余额响应都检查 Content-Length 并对解压后的流再按字节限流；模型 / 节假日条目数、未知模型标签长度有上限，异常形状直接失败而不是无限计算。
- 不保存密钥、不写遥测。只在 `~/.dsh/dsh-pocket-money/cache.json` 缓存公开的日历与规则快照；目录按 0700、缓存文件按 0600 创建，使用唯一临时文件和原子替换，读取缓存也有大小上限。
- 联网仅访问公开数据：`holiday-cn` 镜像、DeepSeek 官方价格页；可选 `rulesUrl` / `rulesPageUrl` 只接受无内嵌凭据的 http(s) 地址，非法配置回退默认值。使用模型接口来源时会访问 `api.deepseek.com/user/balance`；用量走已登录的 DeepSeek Platform。
- 估算值均以 `≈` 标识，实际消费以 DeepSeek 官方账单为准；未定价模型会明确标注并不虚报。

## 安装（本地目录）

从 Releases 下载并解压 `dsh-pocket-money-0.2.0.zip`（或 `dsh-pocket-money-0.2.0.tgz`），然后在 DSH 中通过 **插件 → 添加插件 → 本地目录** 选择包含 `package.json` 的插件目录；也可以让 agent 用 `plugin_manager` 的 `install_bundle` 指向该绝对路径。安装后在插件页应能看到「零花钱」。

## 可选配置

可在 profile 的 `cordis.patch.yml` 中覆盖（无需改代码）：

```yaml
- id: pocket-money
  name: dsh-pocket-money
  config:
    pollMs: 60000          # 客户端轮询毫秒，10s–1h
    balanceCacheMs: 30000   # Host 余额缓存
    usageCacheMs: 60000     # Host 用量缓存
    colorBase: 10           # 余额渐变基准金额
    colorStep: 0.5          # 每档步长
    rulesPageUrl: 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing/'
    rulesUrl: ''            # 可选公开 JSON；只接受 http(s) 且不得内嵌用户名密码
    apiKeyRefs: ['DEEPSEEK_API_KEY']  # 模型接口凭据名列表；最多 16 个、每个 ≤128 字符
```

规则 JSON 形如 `{ "peakWindows": [[540,720],[840,1080]], "peakDays": [1,2,3,4,5] }`（分钟，北京时间）。默认从官方价格页同步、不依赖本仓库托管的地址；如需自有镜像，可在 `rulesUrl` 指向一个公开 JSON 地址。

## 界面与刷新

- 余额：默认 60 秒刷新一次；窗口重新可见 / 聚焦、悬停呼吸灯预览或点击打开面板时触发刷新；Host 有短缓存并限制强制刷新频率。
- 峰谷呼吸灯：客户端每 15 秒重算一次倒计时，不联网；组合面板的预览 / 固定状态只保留在本地界面，不写入配置。
- 每轮对话结束后约 2.5 秒和 9 秒各补刷一次余额与用量。
- 日历与规则：启动时同步，之后每 6 小时检查一次；失败保留上次成功值或内置值，日历缺失时每 30 分钟重试。
- 本次对话花费：跟随当前会话的 `tokenUsage` 投影变化刷新，Host 按日志大小 / 修改时间缓存。
- 会话花费请求失败时保留上次已知值并明确提示「显示上次获取的会话花费」；切换会话时立即清空旧会话的花费并关闭弹窗，不会短暂显示上一会话的金额。

## 已知边界

- 目前 DSH 只支持一个 DeepSeek 账号登录；本插件内置「DeepSeek 账号」来源，并可用 `apiKeyRefs` 接入 DeepSeek API Key 等接口余额。多来源切换已有 Host 集成测试（模拟 API Key 来源与服务端鉴权），但当前机器真实账号仍只有一个，真实多账号环境未端到端验证。
- 品牌行依赖官方 `@deepseek-ai/dsh-client-ui-primitives/client` 的 `BrandWordmark` 导出。该导出不可用时插件不注册品牌槽位，官方品牌保持原样。`sidebar.brand.name` 是单槽位，本插件保留 priority `-2` 以覆盖官方品牌并渲染官方文字与锚点；`dsh-quota-inline` 与 `dsh-peak-light` 均已从 profile 卸载，不再同时显示旧灯或旧余额栏。
- 模型价格表（CNY / 百万 tokens）内置在 `lib/rules.js`，已按 2026-12-29 官方价格页核对：flash 命中 0.02/0.04、未命中 1/2、输出 4/8；pro 命中 0.15/0.30、未命中 4.5/9、输出 13.5/27。后台只自动同步峰谷时段，不会自动改模型价格；官方调价后需要更新 `PRICE_TABLE` 并重载插件，期间金额始终标注为估算值。
- 今日 / 本月用量需要 DeepSeek 账号登录态；仅配置 API Key 时余额可见、用量可能显示为不可用。
- 已完成日期的用量结果保存在 Host 内存中，直到规则 / 日历版本变化或 Host 重启；如果官方平台延迟结算，重启 DSH 后才会重新取这些日期。
- 账号 / 接口面板展示的是合并后的充值 + 赠金；旧平台额度规则若有变化以官方为准。
- 本次对话花费是估算值；首次安装前的历史会话也会被包含（因为统计来自会话日志）。
- 侧栏折叠成窄轨时品牌行隐藏，左下呼吸灯图标升级为可点击按钮，仍打开同一面板；余额数字只在展开时显示。已实机验证窄轨悬停预览、点击固定以及展开 / 收起恢复。

安全策略见 [SECURITY.md](SECURITY.md)，版本记录见 [CHANGELOG.md](CHANGELOG.md)。

## 开发自测

```sh
node --check index.js
node --check client.js
node --test test/rules.test.mjs test/session-cost.test.mjs test/usage.test.mjs test/safety.test.mjs test/host-routes.test.mjs test/host-edge-cases.test.mjs test/client-policy.test.mjs test/naming.test.mjs
```
