# Security and privacy / 安全与隐私

## Supported versions / 支持的版本

| Version | Supported |
| --- | --- |
| 0.2.x | Yes / 是 |

## Reporting a vulnerability / 报告安全问题

Do not paste tokens, API keys, cookies, account
identifiers, real session logs, local paths, or screenshots containing private
content into an Issue or pull request.

请通过 GitHub Security → Report a vulnerability（Security Advisory）私下报告，
或直接联系仓库所有者；不要在 Issue、PR 或截图中粘贴 Token、API Key、Cookie、
账号标识、真实会话日志或本机路径。报告时请提供插件版本、DSH 版本、操作系统、
使用合成数据的最小复现步骤和影响说明。

## Data boundary / 数据边界

- Account balance, API-key balance, Platform usage and the Platform session are
  read on the Host. Only sanitized amounts, labels, model names, times and error
  codes reach the browser; raw tokens, keys, email addresses, phone numbers and
  conversation text are never sent to the page.
- Account-linked requests use fixed HTTPS targets with `redirect: 'error'`. The
  top-up link comes from the official DSH DeepSeek account service and is only
  exposed after HTTPS and credential checks.
- The plugin's two local routes require DSH authentication, accept only GET, and
  additionally require `x-dsh-pocket-money-client: web`. They do not enable CORS.
- Conversation cost reads only usage/model/time metadata from the local session
  log. Session ids are opaque labels, and resolved log paths must stay below the
  real `~/.dsh/sessions` root.
- No credentials or telemetry are written by the plugin. The optional disk cache
  contains only public holiday and peak-rule snapshots.
- All balances and costs are estimates. The official DeepSeek bill is final.
  Model unit prices are built in and were checked against the official pricing
  page on 2026-12-29; only peak windows are refreshed online.

## Public repository checklist / 公开仓库检查

Never commit a DSH profile, `cache.json`, session logs, credentials, real account
data, debug dumps, or screenshots of private conversations. Git author metadata is
public when the repository is public, so keep personal email addresses out of
commit history and prefer GitHub's noreply address for public commits. Enable
private vulnerability reporting, secret scanning and push protection after the
repository becomes public, and consider protecting the default branch.
