# Pocket Money · dsh-pocket-money

[简体中文](README.md) · [English](README.en.md)

[![License: MIT](docs/badges/license-mit.svg)](LICENSE)

A personal DSH plugin that brings the DeepSeek balance, peak/off-peak pricing and the cost of the current conversation together in one place.

![Pocket Money unified panel (synthetic data): source, peak countdown, balance breakdown, today/month usage and top-up link](docs/screenshots/panel.png)

*Figure 1: The Pocket Money unified panel. Rendered by the real plugin UI components in an isolated preview environment with synthetic data; balances, usage and costs are illustrative and contain no real account, balance or conversation.*

> Unofficial personal plugin, not affiliated with DeepSeek. Current version: `0.2.1`, distributed through GitHub Releases and not published to npm.

## Features

- **Balance at a glance**: shows the peak/off-peak breathing dot and the latest DeepSeek balance in the DSH sidebar brand row; green means off-peak and orange means peak.
- **One unified panel**: hover or click the dot/balance to open the same panel with the account or model-API source, official top-up link, peak status and next switch countdown, topped-up/granted breakdown, today/month usage estimates and update time.
- **Conversation cost**: shows the current conversation's estimated cost at the end of the native stats bar below the composer; click it for a per-turn breakdown.
- **Multiple sources**: switch the balance source between the DeepSeek account and model-API sources configured through `apiKeyRefs`.
- **Usable with a collapsed sidebar**: when the sidebar becomes a narrow rail, the bottom-left breathing dot is still a clickable button that opens the same panel.
- **Live pricing rules and calendar**: ships with 2025–2027 holiday snapshots and refreshes peak windows and holiday data from public sources; on failure it falls back to the last successful or built-in values.

## Compatibility and requirements

- **DSH**: `engines.dsh` is `^0.4.0-rc.1`. Verified on **Windows 11 + DSH 0.4.0-rc.1**; other desktop platforms and later DSH versions have not been verified.
- **Node**: `engines.node` requires `>=22` (the DSH host runtime); this plugin has no extra npm dependencies.
- **Browser**: uses the renderer bundled with DSH 0.4.0-rc.1 desktop; standalone browsers and other versions have not been verified.
- **Network and account**: viewing or refreshing balances, usage, rules and holidays usually needs network access. A balance requires an available DeepSeek account source or API-key source; today/month usage requires a DeepSeek account sign-in. With only an API key configured, usage may be unavailable.
- **Permissions**: no administrator or extra system permissions are needed. The plugin is installed as a local directory through the DSH Plugins page, and that directory must remain accessible while the plugin is enabled.

## Installation

### Install from a release (recommended)

1. Open [Releases](https://github.com/BoomKaca/dsh-pocket-money/releases) and download `dsh-pocket-money-0.2.1.zip` (or `.tar.gz`); optionally verify it with the included `SHA256SUMS.txt`.
2. Extract the archive into a local folder you will keep. In the next step select the folder that contains `package.json` (the `dsh-pocket-money-0.2.1` folder inside the zip).
3. In DSH open **Plugins → Add plugin → Local directory** and choose that folder.
4. Confirm that **Pocket Money** (零花钱) is enabled on the Plugins page; if not, turn it on, then refresh or reopen the DSH window.
5. Expected: the Plugins page shows **Pocket Money 0.2.1**, and the sidebar brand row shows the breathing dot and balance. If the balance shows `—`, sign in to a DeepSeek account in DSH or configure an API-key source first.

### Install from source

```powershell
git clone https://github.com/BoomKaca/dsh-pocket-money.git
```

Then choose the cloned folder in **Plugins → Add plugin → Local directory**. The source install uses the same plugin code as the release download; no `npm install` is needed.

### Upgrade and uninstall

- **Upgrade**: download the new release and extract it into a new folder; disable and remove the old version on the Plugins page, then add the new folder, enable it and refresh DSH. The cache and selected source are not migrated or cleared automatically.
- **Uninstall**: disable and remove **Pocket Money** on the Plugins page. Uninstalling does not automatically delete `~/.dsh/dsh-pocket-money/cache.json` or the source selection `dsh-pocket-money/source` in browser local storage; see “Data and privacy” for cleanup.

## Usage

### Quick start

1. **Look at the sidebar brand row**: after installation and a refresh, look to the right of `deepseek HARNESS` at the top-left of the sidebar. You should see a green or orange breathing dot and the latest balance; hover or click them to open the panel.
2. **Open the unified panel**: hovering the dot or balance previews the panel, and clicking pins it in place. Expected: the panel shows the source name, official top-up link (when DSH provides one), peak status and countdown, balance breakdown, today/month usage estimates, an estimate note and update time. Click the trigger again, click outside the panel, or press `Esc` to close it.
3. **View the conversation cost**: in an existing conversation, look at the end of the native stats bar below the composer and click the coin icon with the `≈` amount. Expected: **This conversation cost** opens with the total for the current conversation and the per-turn rows.

> If the balance in step 1 shows `—`, there is no usable balance source or the request failed. Sign in to a DeepSeek account or configure an API-key source, then open the panel again. The panel still explains the failure reason.

![Sidebar brand-row peak/off-peak breathing dot and balance (synthetic data)](docs/screenshots/brand-balance.png)

*Figure 2: The sidebar brand row. Synthetic-data render; the balance is illustrative.*

![Per-turn conversation cost breakdown (synthetic data)](docs/screenshots/session-cost.png)

*Figure 3: The conversation cost popup. Synthetic-data render; amounts and turns are illustrative.*

### Panel and more actions

- **Switch sources**: click the account/API name at the top of the panel to open the source menu and choose the current balance source.
- **Top up**: click **Top up** at the top-right of the panel to open the DeepSeek official top-up page supplied by DSH in a browser tab.
- **Close the panel**: the hover preview closes when the pointer leaves; a pinned panel closes by clicking the trigger again, clicking outside it, or pressing `Esc`.
- **Narrow rail**: after collapsing the sidebar, the bottom-left breathing dot is still a hoverable and clickable button that opens the same panel; expanding the sidebar restores the dot + balance.
- **Peak hours and holidays**: the dot colour and panel text follow the current peak/off-peak period in Beijing time; holidays and peak windows are periodically refreshed from public sources. Treat all estimates as estimates and the official bill as final.

## Configuration

Override settings in the DSH profile's `cordis.patch.yml` under the plugin id `pocket-money`. Reload or refresh DSH after changing them. The common options are:

| Option | Default | Range | Description |
| --- | --- | --- | --- |
| `pollMs` | `60000` | `10000`–`3600000` (ms) | Client refresh interval for balance and usage; 10 seconds to 1 hour. |
| `balanceCacheMs` | `30000` | `1000`–`3600000` (ms) | Host-side balance cache time. |
| `usageCacheMs` | `60000` | `5000`–`3600000` (ms) | Host-side official usage cache time. |
| `colorBase` | `10` | `0.5`–`100000` | Balance baseline for the colour gradient, in the balance currency unit. At or above this value the amount uses the normal secondary text colour; below it the colour shifts by `colorStep`. |
| `colorStep` | `0.5` | `0.1`–`10000` | Step size for the balance colour gradient. |
| `rulesPageUrl` | DeepSeek official pricing page | http(s) URL without embedded credentials | Synchronises peak windows from the official pricing page; an invalid value falls back to the default. |
| `rulesUrl` | empty | Public http(s) JSON URL without embedded credentials | Optional rules JSON. When set it is tried first, falling back to the official pricing page on failure; an invalid value falls back to empty. |
| `apiKeyRefs` | `['DEEPSEEK_API_KEY']` | String array (may be empty); at most 16 entries, 1–128 characters each | DSH credential reference names for model-API balance sources. Never put real keys in this setting. An empty array disables API-key sources. |

The default values, ranges and descriptions of additional advanced/maintenance keys (`forceMinGapMs`, `rulesRefreshMs`, `calendarRefreshMs`, `maxSessionCache`) are in [docs/DETAIL.md](docs/DETAIL.md).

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

A rules JSON looks like `{ "peakWindows": [[540,720],[840,1080]], "peakDays": [1,2,3,4,5] }` (minutes, Beijing time).

## Data and privacy

- **No telemetry**: the plugin does not collect or report usage statistics. Account credentials, tokens and API keys are used only in the DSH Host process; the page receives only sanitised amounts, labels, model names, times and error codes.
- **What is read**: the DeepSeek balance and official Platform usage supplied by DSH, the top-up link, public peak rules and holidays, and usage, model and time metadata from the local session log. Conversation text is neither sent to the plugin nor written to the cache.
- **Local files**: `~/.dsh/dsh-pocket-money/cache.json` caches only public holiday and peak-rule snapshots. Balances, usage and conversation cost are kept in memory only and do not survive a DSH restart or plugin unload. The plugin does not store API keys or account tokens.
- **Local preference**: the DSH renderer's `localStorage` key `dsh-pocket-money/source` stores the currently selected balance-source ID and contains no secrets.
- **Network destinations**: balances and usage come from DeepSeek official endpoints (Platform usage is requested through DSH's DeepSeek account session; model-API balance uses `api.deepseek.com/user/balance`); rules come from the DeepSeek official pricing page or a URL you configure; holidays come from the jsDelivr/GitHub mirrors of `holiday-cn`. The official top-up page opens only when you click **Top up**.
- **Local routes**: the plugin's two local routes require DSH authentication, accept only GET, require a same-origin plugin request header and do not enable CORS. See [SECURITY.md](SECURITY.md) and [docs/DETAIL.md](docs/DETAIL.md).
- **Cleanup**: after quitting DSH, delete `~/.dsh/dsh-pocket-money` to clear the public cache. Uninstalling does not automatically remove that folder or the `dsh-pocket-money/source` preference. To clear the source preference, remove that localStorage key or clear the DSH renderer's site data (this may also clear other local DSH preferences).

## Known limitations

- DSH currently supports only one signed-in DeepSeek account. The plugin supports multiple `apiKeyRefs` sources and the account/source menu, but real multi-account switching has not been verified end to end.
- Today/month usage depends on the DeepSeek account's Platform sign-in; with only an API key, the balance may be visible but usage may be unavailable.
- All balances, usage and conversation costs are estimates. The built-in model price table was last checked against the official pricing page on 2026-12-29; only peak windows refresh automatically. An official price change requires a plugin update; the official DeepSeek bill is the final authority.
- Completed usage dates are cached in Host memory. If the official platform settles late, restart DSH to fetch those dates again.
- The brand-row dot and balance depend on DSH providing the `BrandWordmark` export and the corresponding sidebar slot. If the current DSH version does not provide it, the expanded brand-row trigger is not injected, while the narrow-rail button may still appear when the sidebar is collapsed; the Plugins page still lists the plugin. Compatibility across DSH versions depends on what has actually been verified.
- Only Windows 11 + DSH 0.4.0-rc.1 has been verified; other operating systems, DSH versions and standalone browser environments have not.
- On first installation, the conversation cost includes usage already present in that conversation, because it is estimated from the session log. Switching conversations clears the previous conversation's display and refreshes immediately.
- Failed balance or usage requests show an unavailable message. If a successful value exists for the same Beijing calendar day and rule version, it is marked as the last known value; yesterday's value is never presented as today's.

## FAQ

**Q: Why is no balance shown in the sidebar or panel?**

A: There may be no usable DeepSeek account or API-key source, or the platform/network request may have failed. Sign in to a DeepSeek account in DSH or check the DSH credential referenced by `apiKeyRefs`, then hover or click the breathing dot again. On failure the panel shows the reason or the last known value.

**Q: Why is today/month usage unavailable with only an API key?**

A: Today/month usage comes from the DeepSeek account's Platform session; the API-key balance endpoint does not provide it. Sign in to a DeepSeek account to see usage estimates.

**Q: Where are data and cache stored, and how do I clear them?**

A: Public holiday and peak-rule data is cached in `~/.dsh/dsh-pocket-money/cache.json`. The source selection is stored in `localStorage` under `dsh-pocket-money/source`. Balances, usage and conversation cost are memory-only. Quit DSH and delete the cache folder to clear the cache; uninstalling does not automatically remove the cache or the source preference. See “Data and privacy” for clearing the preference.

**Q: I installed it but cannot see the plugin or breathing dot. What now?**

A: First confirm the Plugins page shows **Pocket Money 0.2.1** and that it is enabled, then refresh or reopen DSH. Confirm the DSH version satisfies `^0.4.0-rc.1` and that the installed folder still exists and contains `package.json`. If this DSH build lacks the `BrandWordmark` export, the expanded sidebar brand row does not inject a trigger; check the bottom-left button with the sidebar collapsed, or retry after updating DSH.

**Q: Which DSH versions and systems are supported?**

A: `engines.dsh` is `^0.4.0-rc.1` and Node `>=22` is required; verified on Windows 11 + DSH 0.4.0-rc.1. Other systems and DSH versions have not been verified.

**Q: Why are the amounts estimates?**

A: Model unit prices are built into the plugin and were last checked against the official pricing page on 2026-12-29; peak windows refresh from the official pricing page, but model prices do not update automatically. Unpriced models are labelled explicitly, and the official DeepSeek bill is final.

## Development and tests

Node `>=22` is required (the verified environment uses Node 24; CI uses Node 24 on `windows-latest`). No `npm install` is needed, and the tests do not depend on real accounts, the network or local user data.

```sh
npm run check
npm test
```

`npm test` currently contains 32 tests covering rules and pricing, conversation cost, usage, Host route authentication and boundaries, same-origin request headers, security and fallback, client policy and naming integrity. The CI workflow runs the same commands on push and pull requests. The full technical description of the architecture, brand slot, refresh timing and data boundaries is in [docs/DETAIL.md](docs/DETAIL.md).

**AI assistance**: AI was used while writing the code, tests and documentation. The content has been reviewed by a human and tested locally and in CI; the maintainer is responsible for the final result.

## Feedback

- For problems or suggestions, use the bug/feature forms in [Issues](https://github.com/BoomKaca/dsh-pocket-money/issues). Include reproduction steps, the DSH version, the plugin version, the operating system and, when needed, redacted logs.
- For security vulnerabilities, follow [SECURITY.md](SECURITY.md) and use a private channel; do not post sensitive details publicly.
- Changes are recorded in [CHANGELOG.md](CHANGELOG.md); downloads and older versions are in [Releases](https://github.com/BoomKaca/dsh-pocket-money/releases).
- Do not put real conversations, snapshots, local paths, accounts, email addresses or tokens in Issues, pull requests, screenshots or logs.

## Versioning

The project follows [Semantic Versioning](https://semver.org/). Changes are recorded in [CHANGELOG.md](CHANGELOG.md) and release downloads are in [Releases](https://github.com/BoomKaca/dsh-pocket-money/releases). The current version is `0.2.1`; breaking changes include migration notes in the changelog.

## Author and repository

Author: BoomKaca · GitHub [@BoomKaca](https://github.com/BoomKaca)

Repository: [BoomKaca/dsh-pocket-money](https://github.com/BoomKaca/dsh-pocket-money). This is an unofficial personal plugin and is not affiliated with DeepSeek.

## Acknowledgements

- Thanks to the [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) platform, its official components and documentation.
- Thanks to [holiday-cn](https://github.com/NateScarlet/holiday-cn) by NateScarlet for holiday data, and to [dsh-peak-light](https://github.com/chenwei2000007/dsh-peak-light) by chenwei2000007 and [dsh-quota-inline](https://github.com/pidongqianqian/dsh-quota-inline) by pidongqianqian for code or design references.
- Full third-party attribution, license texts and modification notes are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md); these credits describe provenance only and imply no endorsement by the original authors, DeepSeek or any listed project.

## License

[MIT](LICENSE) © 2026 BoomKaca.
