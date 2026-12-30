# 零花钱 · dsh-pocket-money

[简体中文](README.md) · [English](README.en.md)

[![License: MIT](docs/badges/license-mit.svg)](LICENSE)

把 DeepSeek 余额、峰谷时段和本次对话花费放到 DSH 一处的个人插件。

![零花钱统一面板（合成数据）：账号来源、峰谷倒计时、余额拆分、今日/本月用量与充值入口](docs/screenshots/panel.png)

*图 1：零花钱统一组合面板。由真实插件界面组件在隔离渲染环境中使用合成数据生成；余额、用量与花费均为演示值，不含真实账号、余额或会话。*

> 非官方个人插件，与 DeepSeek 官方无隶属关系。当前版本 `0.2.1`，通过 GitHub Releases 分发，不发布到 npm。

## 功能概述

- **余额一眼可见**：在 DSH 侧栏品牌行显示峰谷呼吸灯和最新 DeepSeek 余额；谷时为绿色，峰时为橙色。
- **统一组合面板**：悬停或点击呼吸灯/余额，打开同一个面板，查看账号或模型接口来源、官方充值入口、峰谷状态与切换倒计时、充值/赠金拆分、今日/本月用量估算和更新时间。
- **本次对话花费**：在输入框下方原生统计栏末尾显示当前对话的估算花费，点击查看按轮明细。
- **多来源切换**：可在 DeepSeek 账号与 `apiKeyRefs` 配置的模型接口来源之间切换余额来源。
- **折叠侧栏仍可用**：侧栏折叠为窄轨时，左下角的呼吸灯仍是可点击按钮，可打开同一个面板。
- **规则与日历在线更新**：内置 2025–2027 节假日日历，并从官方价格页和公开节假日数据源刷新；失败时回退到上次成功值或内置值。

## 兼容性与环境要求

- **DSH**：`engines.dsh` 为 `^0.4.0-rc.1`。已在 **Windows 11 + DSH 0.4.0-rc.1** 实机验证；其他桌面平台和后续 DSH 版本尚未验证。
- **Node**：`engines.node` 要求 `>=22`（DSH 宿主运行时）；本插件没有额外的 npm 依赖。
- **浏览器**：使用 DSH 0.4.0-rc.1 桌面端自带渲染器；独立浏览器和其他版本未验证。
- **联网与账号**：查看或刷新余额、用量、规则和节假日常需要联网；余额需要可用的 DeepSeek 账号来源或 API Key 来源，今日/本月用量需要 DeepSeek 账号登录。仅配置 API Key 时，用量可能不可用。
- **权限**：无需管理员权限或额外系统权限；通过 DSH 插件页以本地目录方式安装，安装目录在启用期间需要保持可访问。

## 安装

### 从 Release 安装（推荐）

1. 打开 [Releases](https://github.com/BoomKaca/dsh-pocket-money/releases)，下载 `dsh-pocket-money-0.2.1.zip`（或 `.tar.gz`），并可用随附的 `SHA256SUMS.txt` 核对校验值。
2. 将压缩包解压到一个会保留的本地文件夹；下一步要选择包含 `package.json` 的文件夹（zip 解压后的 `dsh-pocket-money-0.2.1` 目录）。
3. 在 DSH 中打开 **插件 → 添加插件 → 本地目录**，选择该文件夹。
4. 在插件页确认「零花钱」已启用；如未启用，打开开关，然后刷新或重新打开 DSH 窗口。
5. 预期：插件页显示 **零花钱 0.2.1**；侧栏品牌行出现呼吸灯和余额。若余额显示 `—`，请先在 DSH 登录 DeepSeek 账号或配置 API Key 来源。

### 从源码安装

```powershell
git clone https://github.com/BoomKaca/dsh-pocket-money.git
```

然后在 **插件 → 添加插件 → 本地目录** 选择克隆下来的目录。源码方式与 Release 版使用同一份插件代码，无需执行 `npm install`。

### 升级与卸载

- **升级**：从 Releases 下载新版本并解压到新文件夹；在插件页停用并移除旧版本，再按安装步骤添加新文件夹、启用并刷新 DSH。缓存和已选来源不会自动迁移或清理。
- **卸载**：在插件页停用并移除「零花钱」。卸载不会自动删除 `~/.dsh/dsh-pocket-money/cache.json` 或浏览器本地存储中的来源选择 `dsh-pocket-money/source`；清理方式见「数据与隐私」。

## 使用

### 快速上手

1. **看侧栏品牌行**：安装并刷新后，看侧栏左上 `deepseek HARNESS` 右侧。应看到绿色或橙色的呼吸灯和最新余额；点击或悬停它们即可打开面板。
2. **打开组合面板**：悬停呼吸灯或余额先预览，点击后固定在当前位置。预期：面板显示来源名称、官方充值入口（若 DSH 提供）、峰谷状态与倒计时、余额拆分、今日/本月用量估算、估算提示和更新时间。再次点击触发器、点击面板外或按 `Esc` 关闭。
3. **查看本次对话花费**：在已有对话中，看输入框下方原生统计栏的末尾，点击硬币图标和 `≈` 金额。预期：弹出「本次对话花费」，显示当前对话总花费和逐轮明细。

> 如果第 1 步的余额显示 `—`，说明目前没有可用的余额来源或请求失败；先登录 DeepSeek 账号或配置 API Key 来源，再重新打开面板。面板仍会说明失败原因。

![侧栏品牌行的峰谷呼吸灯与余额（合成数据）](docs/screenshots/brand-balance.png)

*图 2：侧栏品牌行。合成数据渲染，余额为演示值。*

![本次对话花费分轮明细（合成数据）](docs/screenshots/session-cost.png)

*图 3：本次对话花费弹窗。合成数据渲染，金额与轮次为演示值。*

### 面板与更多操作

- **切换来源**：点击面板顶部的账号/接口名称，展开来源菜单并选择当前余额来源。
- **充值**：点击面板右上角「充值」，在浏览器中打开 DSH 提供的 DeepSeek 官方充值页。
- **关闭面板**：悬停预览在鼠标移开后收起；固定后的面板可通过再次点击触发器、点击面板外或按 `Esc` 关闭。
- **窄轨侧栏**：将侧栏折叠为窄轨后，左下角仍有一个可悬停、可点击的呼吸灯按钮；展开侧栏后恢复呼吸灯 + 余额。
- **峰谷与节假日**：呼吸灯颜色和面板文案会随北京时间当前峰/谷时段变化；节假日和峰时窗口会定期从公开数据源刷新。估算金额以官方账单为准。

## 配置

在 DSH profile 的 `cordis.patch.yml` 中按插件 id `pocket-money` 覆盖配置。修改后重新加载或刷新 DSH。以下为常用配置：

| 配置项 | 默认值 | 取值范围 | 说明 |
| --- | --- | --- | --- |
| `pollMs` | `60000` | `10000`–`3600000`（毫秒） | 客户端刷新余额与用量的间隔；10 秒到 1 小时。 |
| `balanceCacheMs` | `30000` | `1000`–`3600000`（毫秒） | Host 余额缓存时间。 |
| `usageCacheMs` | `60000` | `5000`–`3600000`（毫秒） | Host 官方用量缓存时间。 |
| `colorBase` | `10` | `0.5`–`100000` | 余额渐变基准金额（与余额同币种单位）；余额高于或等于该值时使用普通次要文字色，低于该值后按步长渐变。 |
| `colorStep` | `0.5` | `0.1`–`10000` | 余额颜色渐变步长。 |
| `rulesPageUrl` | DeepSeek 官方价格页 | 无内嵌凭据的 http(s) URL | 从官方价格页同步峰时窗口；非法配置回退默认值。 |
| `rulesUrl` | 空 | 公开 http(s) JSON URL，无内嵌凭据 | 可选的规则 JSON；设置后优先使用，失败时再回退官方价格页；非法配置回退为空。 |
| `apiKeyRefs` | `['DEEPSEEK_API_KEY']` | 字符串数组（可空）；最多 16 个，每个 1–128 字符 | DSH 凭据引用名列表，用于模型接口余额来源；不要把真实密钥写进配置。空数组表示不启用 API Key 来源。 |

其他高级/维护用键（`forceMinGapMs`、`rulesRefreshMs`、`calendarRefreshMs`、`maxSessionCache`）的默认值、范围和说明见 [docs/DETAIL.zh.md](docs/DETAIL.zh.md)。

```yaml
- id: pocket-money
  name: dsh-pocket-money
  config:
    pollMs: 60000
    balanceCacheMs: 30000
    usageCacheMs: 60000
    colorBase: 10
    colorStep: 0.5
    rulesPageUrl: 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing/'
    rulesUrl: ''
    apiKeyRefs: ['DEEPSEEK_API_KEY']
```

规则 JSON 形如 `{ "peakWindows": [[540,720],[840,1080]], "peakDays": [1,2,3,4,5] }`（分钟，北京时间）。

## 数据与隐私

- **不写遥测**：插件不收集、不上报使用统计。账号、Token 与 API Key 只在 DSH Host 进程中使用；页面只接收清洗后的金额、标签、模型名、时间与错误码。
- **读取内容**：DSH 提供的 DeepSeek 余额与官方 Platform 用量、充值链接；公开的峰谷规则与节假日；本机会话日志中的用量、模型与时间元数据。对话正文不会发送给插件或写入缓存。
- **本地文件**：`~/.dsh/dsh-pocket-money/cache.json` 只缓存公开的日历与峰谷规则快照；余额、用量和会话花费只保存在内存中，DSH 重启或插件卸载后不保留。插件不保存 API Key 或账号 Token。
- **本地偏好**：DSH 渲染器的 `localStorage` 使用键 `dsh-pocket-money/source` 保存当前选择的余额来源 ID；其中不含密钥。
- **联网目标**：余额与用量来自 DeepSeek 官方接口（平台用量通过 DSH 的 DeepSeek 账号会话发起，模型接口余额访问 `api.deepseek.com/user/balance`）；规则来自 DeepSeek 官方价格页或你配置的 URL；节假日来自 `holiday-cn` 的 jsDelivr/GitHub 镜像。仅当你点击「充值」时才打开官方充值页。
- **本地接口**：插件自己的两个本地接口要求 DSH 鉴权、仅接受 GET、要求同源插件请求头，且不开启 CORS。详见 [SECURITY.md](SECURITY.md) 和 [docs/DETAIL.zh.md](docs/DETAIL.zh.md)。
- **清除方式**：退出 DSH 后删除 `~/.dsh/dsh-pocket-money` 可清除公开缓存；卸载插件不会自动清除该目录或 `dsh-pocket-money/source` 偏好。要清除来源偏好，可删除该 localStorage 键或清除 DSH 渲染器的站点数据（这可能同时清除其他 DSH 本地偏好）。

## 已知限制

- DSH 目前只支持一个 DeepSeek 账号登录。插件支持多个 `apiKeyRefs` 来源及账号切换菜单，但真实多账号切换尚未端到端验证。
- 今日/本月用量依赖 DeepSeek 账号的 Platform 登录态；仅配置 API Key 时余额可显示，用量可能显示为不可用。
- 所有余额、用量和会话花费均为估算值；模型价格表内置在插件中并按 2026-12-29 官方价格页核对，只有峰时窗口会自动刷新。官方调价后需要更新插件；最终金额以 DeepSeek 官方账单为准。
- 已完成的用量日期会缓存在 Host 内存中；如果官方平台延迟结算，需要重启 DSH 才会重新获取这些日期。
- 品牌行的呼吸灯与余额依赖 DSH 提供的 `BrandWordmark` 导出和对应的侧栏槽位；如果当前 DSH 版本不提供该导出，展开状态下的品牌行触发器不会注入，但折叠侧栏时的窄轨按钮仍可能出现，插件页也会继续显示插件。不同 DSH 版本的兼容性以实际验证为准。
- 目前只在 Windows 11 + DSH 0.4.0-rc.1 上验证；其他操作系统、DSH 版本或独立浏览器环境未验证。
- 首次安装后，会话花费统计会包含该会话已有的历史用量（因为统计来自会话日志）；切换会话时会清空旧会话的显示并立即刷新。
- 余额和用量请求失败时会显示不可用提示；若同一北京时间自然日 / 同一规则版本内有上次成功值，会标记为上次获取的值，不会把昨天当作今天。

## 常见问题（FAQ）

**Q：为什么侧栏或面板里看不到余额？**

A：可能是没有可用的 DeepSeek 账号或 API Key 来源，或者平台/网络请求失败。先在 DSH 登录 DeepSeek 账号，或检查 `apiKeyRefs` 对应的 DSH 凭据；再悬停或点击呼吸灯重试。失败时面板会显示原因或上次已知值。

**Q：只配置 API Key 时，为什么没有今日/本月用量？**

A：今日/本月用量来自 DeepSeek 账号的 Platform 会话，API Key 余额接口不提供这项数据。登录 DeepSeek 账号后才能查看用量估算。

**Q：数据、缓存存在哪里？如何清除？**

A：公开的节假日与峰谷规则缓存在 `~/.dsh/dsh-pocket-money/cache.json`；来源选择保存在 `localStorage` 的 `dsh-pocket-money/source`；余额、用量和会话花费只在内存中。退出 DSH 后删除缓存目录即可清除缓存；卸载不会自动删除缓存或来源偏好，来源偏好的清除方式见「数据与隐私」。

**Q：安装后看不到插件或呼吸灯怎么办？**

A：先确认插件页显示「零花钱 0.2.1」且已启用，然后刷新或重新打开 DSH；确认 DSH 版本满足 `^0.4.0-rc.1`，并检查安装目录仍存在且包含 `package.json`。如果当前 DSH 缺少 `BrandWordmark` 导出，展开的侧栏品牌行不会注入触发器；请查看折叠侧栏后的左下角按钮，或在 DSH 更新后重试。

**Q：支持哪些 DSH 版本和系统？**

A：`engines.dsh` 为 `^0.4.0-rc.1`，Node 要求 `>=22`；已在 Windows 11 + DSH 0.4.0-rc.1 验证。其他系统和 DSH 版本未验证。

**Q：为什么金额是估算值？**

A：模型单价内置在插件中，最近一次按 2026-12-29 官方价格页核对；峰时窗口会从官方价格页刷新，但模型价格不会自动更新。未定价的模型会明确标注，最终以 DeepSeek 官方账单为准。

## 开发与测试

需要 Node `>=22`（验证环境为 Node 24，CI 使用 Node 24 和 `windows-latest`）。项目无需 `npm install`，测试不依赖真实账号、网络或本机用户数据。

```sh
npm run check
npm test
```

`npm test` 当前包含 32 项测试，覆盖规则与计价、会话花费、用量、Host 接口鉴权与边界、同源请求头、安全与失败回退、客户端策略以及命名完整性。CI 在 push 与 pull request 时运行同一组命令。架构、品牌槽位、刷新时序与数据边界的完整技术说明见 [docs/DETAIL.zh.md](docs/DETAIL.zh.md)。

**AI 辅助声明**：本项目的代码、测试和文档编写过程中使用了 AI 辅助；内容已经过人工审阅，并在本地与 CI 中测试，维护者对最终结果负责。

## 参与反馈

- 遇到问题或建议：使用 [Issues](https://github.com/BoomKaca/dsh-pocket-money/issues) 的 bug / feature 表单；请附复现步骤、DSH 版本、插件版本、操作系统和必要时的脱敏日志。
- 安全漏洞：请按 [SECURITY.md](SECURITY.md) 的私密渠道报告，不要公开发布敏感细节。
- 变更记录：[CHANGELOG.md](CHANGELOG.md)；发布包与历史版本：[Releases](https://github.com/BoomKaca/dsh-pocket-money/releases)。
- 不要在 Issue、PR、截图或日志中放入真实对话、快照、本机路径、账号、邮箱或令牌。

## 版本与更新

项目使用 [Semantic Versioning](https://semver.org/)。版本变更记录在 [CHANGELOG.md](CHANGELOG.md)，安装包在 [Releases](https://github.com/BoomKaca/dsh-pocket-money/releases)。当前版本为 `0.2.1`；破坏性变更会在 CHANGELOG 中注明迁移方式。

## 作者与仓库

作者：BoomKaca · GitHub [@BoomKaca](https://github.com/BoomKaca)

仓库：[BoomKaca/dsh-pocket-money](https://github.com/BoomKaca/dsh-pocket-money)。本项目是非官方个人插件，与 DeepSeek 官方无隶属关系。

## 致谢

- 感谢 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 平台、官方组件与文档。
- 感谢 [holiday-cn](https://github.com/NateScarlet/holiday-cn)（NateScarlet）提供节假日数据，以及 [dsh-peak-light](https://github.com/chenwei2000007/dsh-peak-light)（chenwei2000007）与 [dsh-quota-inline](https://github.com/pidongqianqian/dsh-quota-inline)（pidongqianqian）的代码或设计参考。
- 完整第三方归属、许可证文本与修改说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)；以上仅说明来源，不表示原作者、DeepSeek 或任何项目对本插件提供背书。

## 许可证

[MIT](LICENSE) © 2026 BoomKaca。
