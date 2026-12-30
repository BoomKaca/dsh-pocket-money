# Security and privacy / 安全与隐私

## Supported versions / 支持的版本

| Version | Supported |
| --- | --- |
| 0.2.x | Yes / 是 |

## Reporting a vulnerability / 报告安全问题

Do not paste tokens, API keys, cookies, account identifiers, real session logs,
local paths, or screenshots containing private content into an Issue or pull
request. Report privately through GitHub Security → Report a vulnerability
(Security Advisory), or contact the repository owner directly.

请通过 GitHub Security → Report a vulnerability（Security Advisory）私下报告，
或直接联系仓库所有者；不要在 Issue、PR 或截图中粘贴 Token、API Key、Cookie、
账号标识、真实会话日志或本机路径。报告时请提供插件版本、DSH 版本、操作系统、
使用合成数据的最小复现步骤和影响说明。

## Data boundary / 数据边界

- Account balance, API-key balance, Platform usage and the Platform session are
  read on the Host. Only sanitized amounts, labels, model names, times and error
  codes reach the browser; raw tokens, keys, email addresses, phone numbers and
  conversation text are never sent to the page.
  - 中文：账号余额、API Key 余额、Platform 用量和 Platform 会话都在 Host 读取。浏览器只收到清洗后的金额、标签、模型名、时间和错误码；原始 Token、密钥、邮箱、手机号和对话正文不会发送到页面。
- Account-linked requests use fixed HTTPS targets with `redirect: 'error'`. The
  top-up link comes from the official DSH DeepSeek account service and is only
  exposed after HTTPS and credential checks.
  - 中文：关联账号的请求使用固定 HTTPS 目标并设置 `redirect: 'error'`。充值链接来自 DSH 的官方 DeepSeek 账号服务，只有在通过 HTTPS 和无内嵌凭据检查后才会展示。
- The plugin's two local routes require DSH authentication, accept only GET, and
  additionally require `x-dsh-pocket-money-client: web`. They do not enable CORS.
  - 中文：插件的两个本地接口要求 DSH 鉴权、仅接受 GET，并要求 `x-dsh-pocket-money-client: web` 请求头；不启用 CORS。
- Conversation cost reads only usage/model/time metadata from the local session
  log. Session ids are opaque labels, and resolved log paths must stay below the
  real `~/.dsh/sessions` root.
  - 中文：会话花费只读取本地会话日志中的用量、模型和时间元数据。会话 ID 只作为不透明标签使用，解析后的日志路径必须位于真实的 `~/.dsh/sessions` 根目录内。
- No credentials or telemetry are written by the plugin. The optional disk cache
  contains only public holiday and peak-rule snapshots.
  - 中文：插件不写入凭据，也不写遥测。可选的磁盘缓存只包含公开的节假日与峰谷规则快照。
- All balances and costs are estimates. The official DeepSeek bill is final.
  Model unit prices are built in and were checked against the official pricing
  page on 2026-12-29; only peak windows are refreshed online.
  - 中文：所有余额和花费都是估算值，最终以 DeepSeek 官方账单为准。模型单价内置于插件，并已按 2026-12-29 官方价格页核对；只有峰时窗口会在线刷新。

## Public repository checklist / 公开仓库检查

Never commit a DSH profile, `cache.json`, session logs, credentials, real account
data, debug dumps, or screenshots of private conversations. Git author metadata is
public when the repository is public, so keep personal email addresses out of
commit history and prefer GitHub's noreply address for public commits. Enable
private vulnerability reporting, secret scanning and push protection after the
repository becomes public, and consider protecting the default branch.

不要提交 DSH profile、`cache.json`、会话日志、凭据、真实账号数据、调试转储或私人对话截图。仓库公开后 Git 作者元数据也会公开，因此不要在提交历史中使用个人邮箱，公开提交优先使用 GitHub 的 noreply 地址。仓库公开后应启用私密漏洞报告、Secret scanning 和 Push protection，并考虑保护默认分支。
