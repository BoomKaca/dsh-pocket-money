# Changelog

All notable changes to **零花钱 / Pocket Money** are documented here. The
project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.2.1] - 2026-12-31

### Added / 新增

- 新增 `THIRD_PARTY_NOTICES.md`，集中记录第三方组件、数据、工具与完整许可证文本；中英 README 仅保留简短致谢并指向该声明。
  - EN: Added `THIRD_PARTY_NOTICES.md` with third-party components, data, tooling, license texts and modification notes; the Chinese and English READMEs keep only brief credits that point to it.
- 新增英文 README、中英技术详情、贡献指南、Issue/PR 模板、编辑器配置与三张合成数据界面截图。
  - EN: Added the English README, Chinese/English technical details, contribution guide, Issue/PR templates, editor configuration and three synthetic-data UI screenshots.
- 为 `client.js` 与 `index.js` 补充模块职责、Host/Client 边界、关键交互与安全原因的维护注释。
  - EN: Added maintenance comments to `client.js` and `index.js` covering module responsibilities, Host/Client boundaries, key interactions and security rationale.

### Changed / 变更

- 重组中英 README，补齐安装、升级、卸载、配置、数据与隐私、FAQ、反馈与版本说明；MIT 徽章改为项目本地的 SVG，不再加载 Shields.io。
  - EN: Reorganized both READMEs with installation, upgrade, uninstall, configuration, data and privacy, FAQ, feedback and versioning sections; the MIT badge is now a local project SVG and no longer loads Shields.io.
- 发布包文件清单纳入 `README.en.md`、`THIRD_PARTY_NOTICES.md`、`CONTRIBUTING.md` 与 `docs/`，版本升级至 `0.2.1`。
  - EN: Included `README.en.md`, `THIRD_PARTY_NOTICES.md`, `CONTRIBUTING.md` and `docs/` in the published package file list, and bumped the version to `0.2.1`.
- 补全 0.2.0 变更记录与安全边界的中英双语说明，并同步安装包目录和当前版本引用。
  - EN: Completed the Chinese/English changelog for 0.2.0 and security-boundary notes, and updated archive-folder and current-version references.
- 重建 0.2.1 发布资产，使其包含第三方声明、完整许可证和截图；历史 `v0.2.0` tag 与资产保持不变。
  - EN: Rebuilt the 0.2.1 release assets to include third-party notices, full license texts and screenshots; the historical `v0.2.0` tag and assets remain unchanged.

### Security / 安全

- CI 的 checkout 与 setup-node 固定到完整 commit SHA，checkout 禁用持久化凭据，并保留最小权限 `contents: read`。
  - EN: Pinned CI checkout and setup-node to full commit SHAs, disabled persisted credentials in checkout and kept least-privilege `contents: read`.

## [0.2.0] - 2026-12-30

### Changed / 变更

- 完整重命名为「零花钱 / Pocket Money」：包名、仓库名、部署目录、接口路由、缓存目录、`localStorage` 键、HTTP 请求头与样式前缀全部统一更新，不兼容旧的内部标识。
  - EN: Fully renamed to Pocket Money (零花钱): the package name, repository name, deployment directory, HTTP routes, cache directory, `localStorage` key, HTTP request header and CSS prefix were all updated consistently. The old internal identifiers are not supported.
- 面板预览跟随鼠标，中文文案精简为单行，面板宽度 360px 且窄屏自适应。
  - EN: The panel preview follows the pointer; Chinese copy was shortened to single lines; the panel is 360px wide and adapts on narrow screens.
- 本次对话花费切换会话时立即清空，刷新失败保留上次值并明确标注；点击弹窗内部不再误关闭。
  - EN: Conversation cost is cleared immediately when switching sessions; a failed refresh keeps the last known value and labels it clearly; clicks inside the popup no longer close it.
- 折叠窄轨呼吸灯升级为可点击按钮，仍可打开同一面板。
  - EN: The collapsed-rail breathing dot is now a clickable button and still opens the same panel.
- 作者与仓库地址更新为 `BoomKaca`。
  - EN: Author and repository links now point to `BoomKaca`.

### Added / 新增

- 侧栏品牌行的峰谷呼吸灯 + DeepSeek 余额，官方 `BrandWordmark` 与自有浮层按钮组合。
  - EN: Peak/off-peak breathing dot and DeepSeek balance in the sidebar brand row, combining the official `BrandWordmark` with a plugin-owned overlay button.
- 悬停即预览、点击固定的统一组合面板：账号 / 模型接口切换、官方充值入口、峰谷状态与倒计时、充值 / 赠金拆分、今日 / 本月用量、更新时间。
  - EN: Unified panel with hover preview and click-to-pin: account/model-API switching, official top-up link, peak status and countdown, topped-up/granted breakdown, today/month usage and update time.
- 本次对话花费：底部原生统计栏中的金额，以及按轮明细弹窗。
  - EN: Conversation cost: an amount in the native bottom stats bar and a per-turn detail popup.
- 2025–2027 节假日快照、官方价格页峰谷规则同步和可选规则 JSON。
  - EN: 2025–2027 holiday snapshots, peak-window sync from the official pricing page and optional rules JSON.
- 可选 `apiKeyRefs` 与 `DEEPSEEK_API_KEY` 余额来源；多来源切换。
  - EN: Optional `apiKeyRefs` and `DEEPSEEK_API_KEY` balance sources, with multi-source switching.
- 32 项自动化测试，覆盖规则、计价、接口鉴权、同源请求头、密钥隔离、失败回退、损坏日志、目录联接逃逸、响应限流与命名完整性。
  - EN: 32 automated tests covering rules, pricing, route authentication, same-origin request headers, credential isolation, failure fallback, corrupt logs, directory-junction escapes, response limits and naming integrity.

### Security / 安全

- 两个本地接口要求 DSH 鉴权、GET 与同源客户端请求头；统一安全响应头、禁用 CORS。
  - EN: Both local routes require DSH authentication, GET and the same-origin client request header; security response headers are consistent and CORS is disabled.
- 凭据只在 Host 使用；对充值链接、可配置规则地址与重定向策略进行校验。
  - EN: Credentials are used only on the Host; the top-up link, configurable rules URLs and redirect policies are validated.
- 远程响应流式限流，模型 / 日历 / 缓存条目有界；会话日志路径通过 `realpath` 限制在 sessions 根内。
  - EN: Remote responses are stream-limited and model/calendar/cache entries are bounded; session-log paths are restricted to the sessions root through `realpath`.
- 修复跨零点用量缓存回退、并发刷新返回值与过期提示文案问题。
  - EN: Fixed cross-midnight usage-cache fallback, concurrent-refresh return values and stale-value message wording.
