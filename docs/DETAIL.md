# Pocket Money technical details · dsh-pocket-money

[简体中文](DETAIL.zh.md) · [English](DETAIL.md)

Back to the user guide: [README](../README.md) · [English README](../README.en.md)

This document expands on implementation details omitted from the README: architecture boundaries, brand slot, panel interaction, refresh and cache timing, pricing, configuration and network security. All amounts are estimates; the official DeepSeek bill is final.

## Scope and architecture

- The plugin has a Host side and a browser Client side: the Host entry is `index.js`, with pure logic in `lib/`; the Client entry is `client.js`. Tests live in `test/`.
- The Host owns the DSH DeepSeek account service, the Platform session, model-API balances, the official pricing page and holidays, session-log reads, the disk cache and the two local HTTP routes. The browser receives only sanitised amounts, labels, model names, times and error codes.
- The Client owns React rendering, DSH slot registration, local preview/pin state and the `localStorage` source preference. It does not access credentials or read session logs directly.
- The project is ESM with no build step and no runtime npm dependencies; DSH can load it from a local directory without running `npm install`.

## Brand row, overlay and narrow rail

- The official sidebar brand row is itself a “New session” button and the whole block has `aria-hidden`. The plugin renders the official `BrandWordmark` plus a zero-width positioning anchor in the `sidebar.brand.name` slot (priority `-2`); the actual interactive breathing dot and balance are a button in `shell.overlay` positioned to the right of the anchor. Clicking the balance therefore cannot accidentally start a new session, while keyboard and screen-reader access is preserved.
- The brand-row position comes from the anchor's `getBoundingClientRect()` (`left = rect.right`, `top = rect.top + 1`) and is remeasured by a ResizeObserver and window resize events.
- LayoutBridge in `sidebar.footer.action` publishes whether the sidebar is wide. The trigger mode is: brand mode when an anchor exists; rail mode when there is no anchor and the sidebar is collapsed; otherwise nothing is rendered. When the sidebar collapses, the brand row hides and the plugin shows a 24px clickable button at the bottom-left (dot only, still with the full accessible label); hover preview and click-to-pin open the same panel.
- The trigger has `aria-haspopup="dialog"`, `aria-expanded` and an `aria-label` updated with the source and balance; focus styling uses DSH theme tokens. The breathing pulse is disabled under `prefers-reduced-motion: reduce`.
- Panel, button and popup styles all use the `pm-` prefix. Colours, radii, shadows, font sizes, scrollbars and accent colours use DSH's `--dsw-*` / `--dsh-*` theme variables, avoiding clashes with DSH or other plugins and keeping light/dark themes compatible. The peak/off-peak dot uses fixed orange (peak) and green (off-peak) to convey state; the balance colour uses `color-mix` with theme tokens.
- If the current DSH does not provide the `BrandWordmark` export, the plugin does not register the `sidebar.brand.name` slot and no expanded brand-row trigger is injected; the narrow-rail button may still appear when the sidebar is collapsed. The slot is a single slot, so plugins occupying it at the same time override one another.

## Panel interaction and refresh timing

- Hovering (`mouseenter`) opens a preview and records the pointer position; pointer movement makes the preview follow within the trigger area. The panel is placed 12px to the right/below the pointer, flipped or clamped at viewport edges, with a maximum width of 360px and a height clamped to 160–430px by content and viewport.
- After leaving the trigger, preview close is delayed by 220ms; if the pointer enters the panel, closing is cancelled and the preview stays. Clicking the trigger toggles the pinned state; when pinned, leaving the trigger does not close it. Clicking the trigger again, clicking outside the panel, or pressing `Esc` closes it. A `pointerdown` inside the panel does not accidentally trigger the outside-click close.
- Keyboard activation has no pointer coordinates, so the panel falls back to positioning next to the trigger. The panel uses `role="dialog"` with a localised `aria-label`; the source menu uses `menu` / `menuitemradio` semantics.
- The breathing-dot countdown is recalculated every 15 seconds from the current time, rules and holidays, without network requests.
- Balance/usage: the Client loads once, refreshes on window focus or becoming visible, and polls while visible at `pollMs` (default 60 seconds). Hovering the preview or clicking to open the panel requests a forced refresh when the state is older than 15 seconds.
- The Host applies `balanceCacheMs` (default 30 seconds) and `usageCacheMs` (default 60 seconds) separately; when an older value exists, `forceMinGapMs` (default 4 seconds) further protects upstreams from rapid repeated requests. A Client refresh request can therefore still receive a value from the Host's short cache.
- The conversation-cost component follows changes to the current session's `tokenUsage` projection and, after the first request, schedules another cost/state refresh at about 2.5 seconds and 9 seconds (to wait for settlement and usage updates).
- Rules and calendars sync at startup. The Host timer wakes every `min(30 minutes, rulesRefreshMs, calendarRefreshMs)` and refreshes each source when its own interval (default 6 hours) has elapsed. A failed rules refresh retries at the next wake; a missing calendar for the current year is retried on every wake. The peak countdown depends only on loaded rules/calendar and does not wait for the network.

## Balance, usage and conversation cost

### Balance

- The DeepSeek account source reads the balance through DSH's `deepseekAccount` service. Model-API sources read balances with the DSH credential named by `apiKeyRefs` and call `https://api.deepseek.com/user/balance`. Credentials are used only in Host memory and are not written to the page or cache.
- Balance responses are normalised to status, total, topped-up balance, granted balance, currency, last update time and a stale flag; multi-currency wallets are kept as a list. On failure, a previous successful value is kept with `stale` set; the page shows unavailable or “Showing the last known balance”.
- The top-up link comes from the account service and is accepted only if it is HTTPS and has no embedded credentials; when missing or invalid, no top-up entry is rendered. The official page opens only on click, with `noopener noreferrer` and `no-referrer` on the new tab.

### Today / month usage

- The Host requests official usage with DSH's signed-in account Platform session; the endpoint is based on the Platform session's origin with `/api/v0/usage/by_api_key/amount` and the Beijing timezone. The Platform token is used only in request headers and is never sent to the browser.
- Today and month ranges use Beijing calendar days. The month is assembled day by day using the hourly peak/off-peak price so the official cross-midnight day buckets are not mispriced. Results for completed dates are cached in Host memory and cleared when the rule/calendar version changes or the Host restarts.
- Failures return sanitised error codes such as signed out, session expired or unavailable. Old values never masquerade as today across midnight and yesterday is not double-counted in the month; fallback is allowed only within the same Beijing calendar day and rule version.
- Without a DeepSeek account there may be no account balance source; with only an API key the balance can work, but usage still depends on the DeepSeek account session.

### Conversation cost

- Conversation cost reads `session.v4.jsonl.zstd` logs under `~/.dsh/sessions` and parses token counts, models and timestamps from usage events. It does not extract to temporary files and never displays or uploads conversation text.
- The sessionId is accepted only as an opaque label. The resolved log path must remain under the real sessions root after `realpath`; directory junctions and symlink escapes are rejected. Session-path and cost caches both have entry limits.
- Cost is calculated from the built-in model price table and the peak/off-peak rules at the event time. The browser receives per-turn summaries, the total, whether some usage is unpriced and unknown model names.
- When sessionId changes, the Client immediately clears the previous session's cost, error, stale flag and popup state. Within the same session, a failed request keeps the last successful value and marks it stale, showing “Showing the last known conversation cost”. Switching sessions never briefly shows the previous session's amount. Clicking inside the popup does not close it; an outside `pointerdown` or `Esc` closes it.
- Price table (CNY per million tokens, off-peak / peak):

| Model group | Cache hit | Cache miss | Output |
| --- | --- | --- | --- |
| `deepseek-flash` (including several flash aliases) | 0.02 / 0.04 | 1 / 2 | 4 / 8 |
| `deepseek-v4-pro` | 0.15 / 0.30 | 4.5 / 9 | 13.5 / 27 |

- The price table is in `lib/rules.js` and was last checked against the official pricing page on 2026-12-29. Background refresh updates only peak windows, not model prices. Unpriced models are not silently charged at zero; they are labelled unpriced. Usage already present in a conversation before the first installation is included because the estimate comes from the session log.

## Advanced configuration reference

All keys live under `config`; numeric values are clamped to the stated ranges by `numberOr`, and invalid URLs fall back to the default or empty value. The README lists the common options; here are all keys supported by the implementation:

| Option | Default | Range | Description |
| --- | --- | --- | --- |
| `pollMs` | `60000` | `10000`–`3600000` (ms) | Client balance/usage poll interval while visible. |
| `balanceCacheMs` | `30000` | `1000`–`3600000` (ms) | Host balance cache time. |
| `usageCacheMs` | `60000` | `5000`–`3600000` (ms) | Host Platform usage cache time. |
| `forceMinGapMs` | `4000` | `0`–`60000` (ms) | Minimum gap between upstream refresh attempts when an older value exists; `0` disables this extra throttle. |
| `rulesRefreshMs` | `21600000` | `60000`–`604800000` (ms) | Peak-rules refresh interval; 6 hours by default. |
| `calendarRefreshMs` | `21600000` | `60000`–`604800000` (ms) | Holiday-calendar refresh interval; 6 hours by default. |
| `rulesPageUrl` | `https://api-docs.deepseek.com/zh-cn/quick_start/pricing/` | credential-free http(s) URL | Official pricing page used to parse peak windows; invalid values fall back to the default URL. |
| `rulesUrl` | empty | public, credential-free http(s) JSON URL | Optional rules JSON, tried before the pricing page and falling back to it on failure; invalid values fall back to empty. |
| `apiKeyRefs` | `['DEEPSEEK_API_KEY']` | string array, at most 16 entries, 1–128 characters each | DSH credential reference names; an empty array disables all API-key balance sources; control characters are filtered and duplicates removed. |
| `colorBase` | `10` | `0.5`–`100000` | Balance colour-gradient baseline, in the balance currency unit. |
| `colorStep` | `0.5` | `0.1`–`10000` | Balance colour-gradient step. |
| `maxSessionCache` | `32` | `1`–`200` | Number of session-cost results kept in Host memory; the session-path cache limit is `max(64, 8 × maxSessionCache)`. |

## Network and security boundaries

- **Routes**: `/dsh-pocket-money/api/state` and `/dsh-pocket-money/api/session` are registered with DSH `webServer` using `auth: 'required'`. They accept only GET (other methods return 405 with `Allow: GET`) and require `x-dsh-pocket-money-client: web` (missing header returns 403). No CORS headers are registered.
- **Response headers**: JSON responses carry `cache-control: no-store`, `pragma: no-cache`, `cross-origin-resource-policy: same-origin`, `referrer-policy: no-referrer`, `x-frame-options: DENY`, `x-permitted-cross-domain-policies: none`, `x-content-type-options: nosniff` and an exact `content-length`.
- **Fixed HTTPS targets**: credentialed balance/Platform requests use HTTPS and `redirect: 'error'`. The API-key balance request times out after 12 seconds and the Platform usage request after 15 seconds; response bodies are limited to 64 KB and 4 MB respectively. The top-up URL comes from DSH account state and passes HTTPS and credential checks.
- **Public data requests**: holidays try the three `holiday-cn` mirrors (fastly.jsdelivr.net, cdn.jsdelivr.net, raw.githubusercontent.com) with a 12-second timeout and 512 KB body limit; rules JSON has a 12-second timeout and 256 KB limit; the official pricing page has a 15-second timeout and 2 MB limit. These requests may follow redirects, carry no credentials and are byte-limited after decompression.
- **Rules and calendar shapes**: model/holiday entry counts, session/cache entry counts and unknown-model label lengths have limits; unexpected JSON shapes are ignored or fail rather than cause unbounded computation.
- **Disk cache**: only `~/.dsh/dsh-pocket-money/cache.json` is written, containing public rules, calendars and update times. The directory is created with 0700 and the file with 0600; writes use a unique temporary file with the PID and a random suffix, then atomically rename it; reads check a 2 MB size limit. A cache-write failure keeps the live values in memory.
- **No persisted sensitive data**: API keys, Platform tokens, account identifiers, raw usage responses, conversation text and conversation cost are not written to the disk cache. The plugin writes no telemetry and stores no secrets.
- **Local preference**: only `dsh-pocket-money/source` (the current balance-source ID) is stored in renderer `localStorage`, with no secret. Deleting the cache directory or uninstalling the plugin does not automatically remove that preference.

## Known implementation constraints

- DSH currently supports only one signed-in DeepSeek account. Multiple `apiKeyRefs` can be used as balance sources at the same time, but a real multi-account environment has not been verified end to end.
- Today/month usage depends on the Platform account session; with only an API key there is only the balance source.
- The model price table is static. Peak windows refresh online, but a price change requires updating `lib/rules.js` and reloading the plugin. All amounts remain estimates.
- Usage for completed dates is cached only in Host memory; if Platform settles late, restart DSH to fetch it again.
- Conversation cost is an estimate and includes usage that existed in the conversation before the plugin was first installed.
- The brand row depends on the official `BrandWordmark` export and the single brand slot; a DSH major upgrade may change that export or the slot. The display conditions for the brand row and narrow-rail button are described above.
- Verified on Windows 11 + DSH 0.4.0-rc.1 only; other platforms, DSH versions and standalone browsers have not been verified.

See [SECURITY.md](../SECURITY.md) for security reporting and public-repository notes.
