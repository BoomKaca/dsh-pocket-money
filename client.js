/**
 * 零花钱 / dsh-pocket-money — browser half.
 *
 * Registers the DSH client slots (brand anchor, sidebar layout bridge, overlay
 * trigger and composer-dock cost pill) and owns only presentation and UI state.
 *
 * Host/Client boundary: this file never reads credentials, account data or
 * session logs. The Host routes return sanitized amounts, labels, model names,
 * times and error codes; the only credential-adjacent value here is the
 * selected source id kept in localStorage under SOURCE_KEY.
 *
 * Attribution: portions of the peak/off-peak indicator, dot styling, brand-slot
 * integration and time helpers are adapted from dsh-peak-light 0.2.0
 * (MIT, © 2026 chenwei2000007). The currency-symbol helper is adapted from
 * dsh-quota-inline 0.1.2 (MIT, © 2026 pidongqianqian). See THIRD_PARTY_NOTICES.md;
 * no endorsement by the original authors is implied.
 *
 * No build step; the only Harness import is the official BrandWordmark.
 */
window.__ModuleLoader__.load({
  id: 'dsh-pocket-money',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement
    const { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } = React
    let BrandWordmark = null
    try {
      const primitives = require('@deepseek-ai/dsh-client-ui-primitives/client')
      BrandWordmark = primitives && primitives.BrandWordmark
    } catch {
      /* the official brand export is unavailable: the official brand stays in place */
    }

    const NS = 'pocket-money'
    const STATE_ROUTE = '/dsh-pocket-money/api/state'
    const SESSION_ROUTE = '/dsh-pocket-money/api/session'
    const SOURCE_KEY = 'dsh-pocket-money/source'
    const PANEL_WIDTH = 360
    const DAY_MS = 86_400_000
    const BEIJING_OFFSET_MS = 8 * 3_600_000
    const FALLBACK_RULES = {
      peakWindows: [[9 * 60, 12 * 60], [14 * 60, 18 * 60]],
      peakDays: [1, 2, 3, 4, 5],
      timezoneOffsetMinutes: 480,
    }

    const ZH = {
      'source.account': 'DeepSeek 账号',
      'source.api': '模型接口 · {ref}',
      'source.none': '余额来源',
      'panel.title': '零花钱',
      'trigger.aria': '打开余额与峰谷面板',
      'account.switch': '切换余额来源',
      'account.switchAria': '切换当前账号或模型接口',
      'topUp': '充值',
      'balance.title': '余额',
      'balance.toppedUp': '充值余额',
      'balance.granted': '赠金余额',
      'usage.today': '今日用量',
      'usage.month': '本月用量',
      'updated': '更新于 {time}',
      'updatedNever': '尚未更新',
      'click.one': '当前只有一个余额来源',
      'click.two': '点击切换余额来源',
      'click.many': '点击选择余额来源',
      'menu.label': '选择余额来源',
      'menu.refresh': '立即刷新',
      'peakHeadline': '峰时 · {when} 转谷时 · 还剩 {remaining}',
      'offPeakHeadline': '谷时 · {holiday}{when} 转峰时 · 还剩 {remaining}',
      'peakStatus': '峰时 · {when} 转谷时',
      'offPeakStatus': '谷时 · {holiday}{when} 转峰时',
      'peak.remaining': '还剩 {remaining}',
      'rule': '工作日 {windows}（北京时间，节假日除外）',
      'today': '今天',
      'tomorrow': '明天',
      'calendarWarning': '{year} 年节假日日历暂未更新，暂按周一至周五计算',
      'unit.day': '天', 'unit.hour': '小时', 'unit.min': '分钟', 'unit.sec': '秒',
      'aria.peak': '峰时，{when}切换',
      'aria.off': '谷时，{when}切换',
      'usage.signedOut': '登录 DeepSeek 账号后可查看用量',
      'usage.expired': '登录已失效，请重新登录',
      'usage.unavailable': '用量暂不可用',
      'usage.stale': '显示上次获取的用量',
      'usage.partial': '部分模型未计价',
      'usage.incomplete': '部分日期用量暂未取得',
      'balance.unavailable': '余额暂不可用',
      'balance.signedOut': '未登录或未配置可用账号',
      'balance.stale': '显示上次获取的余额',
      'session.title': '本次对话花费',
      'session.turn': '第 {n} 轮',
      'session.empty': '本会话尚无计费记录',
      'session.unpriced': '未定价',
      'session.note': '估算值，实际以账单为准',
      'session.partial': '含未定价模型：{models}',
      'session.loading': '正在获取本次对话花费',
      'session.unavailable': '会话花费暂不可用',
      'session.stale': '显示上次获取的会话花费',
      'session.aria': '本次对话花费 {amount}，点击查看分轮明细',
      'estimate.note': '估算值，以账单为准',
      'listSep': '、',
    }

    const EN = {
      'source.account': 'DeepSeek account',
      'source.api': 'API {ref}',
      'source.none': 'Balance source',
      'panel.title': 'Pocket Money',
      'trigger.aria': 'Open balance and peak panel',
      'account.switch': 'Switch balance source',
      'account.switchAria': 'Switch current account or model API',
      'topUp': 'Top up',
      'balance.title': 'Balance',
      'balance.toppedUp': 'Topped-up',
      'balance.granted': 'Granted',
      'usage.today': 'Today',
      'usage.month': 'This month',
      'updated': 'Updated {time}',
      'updatedNever': 'Not updated yet',
      'click.one': 'Only one balance source',
      'click.two': 'Click to switch balance source',
      'click.many': 'Click to choose a balance source',
      'menu.label': 'Choose balance source',
      'menu.refresh': 'Refresh now',
      'peakHeadline': 'Peak · off-peak at {when} · {remaining} left',
      'offPeakHeadline': 'Off-peak · {holiday}peak at {when} · {remaining} left',
      'peakStatus': 'Peak · off-peak at {when}',
      'offPeakStatus': 'Off-peak · {holiday}peak at {when}',
      'peak.remaining': '{remaining} left',
      'rule': 'Weekdays {windows} (Beijing; holidays off-peak)',
      'today': 'today',
      'tomorrow': 'tomorrow',
      'calendarWarning': 'The {year} holiday calendar is not updated yet; weekdays are used as a fallback',
      'unit.day': 'd', 'unit.hour': 'h', 'unit.min': 'm', 'unit.sec': 's',
      'aria.peak': 'Peak, switches at {when}',
      'aria.off': 'Off-peak, switches at {when}',
      'usage.signedOut': 'Sign in to a DeepSeek account to see usage',
      'usage.expired': 'Sign-in expired; sign in again',
      'usage.unavailable': 'Usage is temporarily unavailable',
      'usage.stale': 'Showing the last known usage',
      'usage.partial': 'Some models are not priced',
      'usage.incomplete': 'Some dates are not available yet',
      'balance.unavailable': 'Balance is temporarily unavailable',
      'balance.signedOut': 'No signed-in account or available API source',
      'balance.stale': 'Showing the last known balance',
      'session.title': 'This conversation cost',
      'session.turn': 'Turn {n}',
      'session.empty': 'No billable records in this conversation yet',
      'session.unpriced': 'unpriced',
      'session.note': 'Estimated; official bill wins',
      'session.partial': 'Unpriced models: {models}',
      'session.loading': 'Loading this conversation’s cost',
      'session.unavailable': 'Conversation cost is temporarily unavailable',
      'session.stale': 'Showing the last known conversation cost',
      'session.aria': 'This conversation cost {amount}; click for the per-turn breakdown',
      'estimate.note': 'Estimated; official bill wins',
      'listSep': ', ',
    }

    // ---- small helpers -----------------------------------------------------

    function pad2(value) {
      return value < 10 ? `0${value}` : String(value)
    }

    function bjParts(instantMs) {
      const shifted = new Date(instantMs + BEIJING_OFFSET_MS)
      const year = shifted.getUTCFullYear()
      const month = shifted.getUTCMonth() + 1
      const day = shifted.getUTCDate()
      const hour = shifted.getUTCHours()
      const minute = shifted.getUTCMinutes()
      return {
        year, month, day, hour, minute,
        weekday: shifted.getUTCDay(),
        minuteOfDay: hour * 60 + minute,
        dateKey: `${year}-${pad2(month)}-${pad2(day)}`,
        dayStartMs: Date.UTC(year, month - 1, day) - BEIJING_OFFSET_MS,
      }
    }

    function hasOwn(object, key) {
      return Boolean(object) && Object.prototype.hasOwnProperty.call(object, key)
    }

    function localIsPeak(instantMs, rules, holidays) {
      const parts = bjParts(instantMs)
      if (!rules.peakDays.includes(parts.weekday)) return false
      if (hasOwn(holidays, parts.dateKey)) return false
      return rules.peakWindows.some(([start, end]) => parts.minuteOfDay >= start && parts.minuteOfDay < end)
    }

    function localNextSwitch(instantMs, rules, holidays) {
      const current = localIsPeak(instantMs, rules, holidays)
      const { dayStartMs } = bjParts(instantMs)
      const candidates = []
      for (let day = 0; day < 22; day += 1) {
        const base = dayStartMs + day * DAY_MS
        candidates.push(base)
        for (const [start, end] of rules.peakWindows) {
          candidates.push(base + start * 60_000, base + end * 60_000)
        }
      }
      candidates.sort((a, b) => a - b)
      for (const at of candidates) {
        if (at <= instantMs) continue
        if (localIsPeak(at, rules, holidays) !== current) return at
      }
      return null
    }

    function clockTime(timestamp) {
      const date = new Date(timestamp)
      return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
    }

    function symbolFor(currency) {
      if (currency === 'CNY') return '¥'
      if (currency === 'USD') return '$'
      if (currency === 'EUR') return '€'
      return ''
    }

    function formatMoney(value, currency = 'CNY', approx = false) {
      if (value === null || value === undefined) return '—'
      const numeric = Number(value)
      if (!Number.isFinite(numeric)) return '—'
      const symbol = symbolFor(currency)
      const sign = numeric < 0 ? '-' : ''
      const abs = Math.abs(numeric)
      const prefix = approx ? '≈ ' : ''
      if (abs === 0) return `${prefix}${sign}${symbol}0.00`
      if (abs < 0.01) return `${prefix}${sign}<${symbol}0.01`
      return `${prefix}${sign}${symbol}${abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    }

    function formatCost(value, approx = true) {
      if (value === null || value === undefined) return '—'
      const numeric = Number(value)
      if (!Number.isFinite(numeric)) return '—'
      const abs = Math.abs(numeric)
      const sign = numeric < 0 ? '-' : ''
      const prefix = approx ? '≈ ' : ''
      if (abs === 0) return `${prefix}¥0.00`
      const digits = abs < 0.0001 ? 6 : abs < 0.01 ? 5 : abs < 0.1 ? 4 : abs < 1 ? 3 : 2
      return `${prefix}${sign}¥${abs.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
    }

    function formatWindows(windows, t) {
      return windows.map(([start, end]) => {
        const startHour = Math.floor(start / 60)
        const endHour = Math.floor(end / 60)
        return `${pad2(startHour)}:${pad2(start % 60)}–${pad2(endHour)}:${pad2(end % 60)}`
      }).join(t('listSep'))
    }

    function formatRemaining(ms, t) {
      if (ms === null || ms === undefined) return '—'
      const total = Math.max(0, Math.round(Number(ms) / 1000))
      const days = Math.floor(total / 86400)
      const hours = Math.floor((total % 86400) / 3600)
      const minutes = Math.floor((total % 3600) / 60)
      if (days > 0) return `${days}${t('unit.day')} ${hours}${t('unit.hour')}`
      if (hours > 0) return `${hours}${t('unit.hour')} ${minutes}${t('unit.min')}`
      if (minutes > 0) return `${minutes}${t('unit.min')}`
      return `${total}${t('unit.sec')}`
    }

    function switchLabel(nextMs, nowMs, t) {
      if (nextMs === null || nextMs === undefined) return '—'
      const next = bjParts(nextMs)
      const now = bjParts(nowMs)
      const dayDiff = Math.round((next.dayStartMs - now.dayStartMs) / DAY_MS)
      const hm = `${pad2(next.hour)}:${pad2(next.minute)}`
      if (dayDiff === 0) return `${t('today')} ${hm}`
      if (dayDiff === 1) return `${t('tomorrow')} ${hm}`
      return `${next.month}/${next.day} ${hm}`
    }

    function peakTexts(now, data, t) {
      const rules = data?.rules
        ? {
            peakWindows: Array.isArray(data.rules.peakWindows) ? data.rules.peakWindows : FALLBACK_RULES.peakWindows,
            peakDays: Array.isArray(data.rules.peakDays) ? data.rules.peakDays : FALLBACK_RULES.peakDays,
          }
        : FALLBACK_RULES
      const holidays = data?.calendar?.holidays && typeof data.calendar.holidays === 'object' ? data.calendar.holidays : {}
      const parts = bjParts(now)
      const peak = localIsPeak(now, rules, holidays)
      const next = localNextSwitch(now, rules, holidays)
      const when = switchLabel(next, now, t)
      const remaining = formatRemaining(next === null ? null : next - now, t)
      const holiday = hasOwn(holidays, parts.dateKey) ? `${holidays[parts.dateKey] || ''} · ` : ''
      const headline = peak
        ? t('peakHeadline', { when, remaining })
        : t('offPeakHeadline', { holiday, when, remaining })
      const status = peak
        ? t('peakStatus', { when })
        : t('offPeakStatus', { holiday, when })
      const ruleText = t('rule', { windows: formatWindows(rules.peakWindows, t) })
      const years = Array.isArray(data?.calendar?.years) ? data.calendar.years : []
      const warning = years.includes(parts.year) ? '' : t('calendarWarning', { year: parts.year })
      return {
        peak,
        when,
        remaining,
        holiday,
        status,
        headline,
        ruleText,
        warning,
        title: [headline, ruleText, warning].filter(Boolean).join('\n'),
        aria: peak ? t('aria.peak', { when }) : t('aria.off', { when }),
      }
    }

    function colorProgress(amount, base, step) {
      if (!Number.isFinite(amount) || amount >= base) return 0
      if (amount <= 0) return 1
      const steps = Math.max(1, Math.round(base / step))
      const down = Math.max(0, Math.min(steps, Math.floor((base - amount) / step)))
      return down / steps
    }

    function sourceLabel(source, t) {
      if (!source) return t('source.none')
      if (source.kind === 'account') return t('source.account')
      return t('source.api', { ref: source.ref || '' })
    }

    function usageText(usage) {
      if (!usage || usage.ok !== true) return '—'
      return formatCost(usage.amount, true)
    }

    function usageNote(usage, t) {
      if (!usage) return ''
      if (usage.ok !== true) {
        if (usage.code === 'SIGNED_OUT') return t('usage.signedOut')
        if (usage.code === 'SESSION_EXPIRED') return t('usage.expired')
        return t('usage.unavailable')
      }
      const notes = []
      if (usage.partial) notes.push(t('usage.partial'))
      if (usage.incomplete) notes.push(t('usage.incomplete'))
      if (usage.stale) notes.push(t('usage.stale'))
      return notes.join(' · ')
    }

    // ---- shared client store ----------------------------------------------

    function readStoredSource() {
      try { return window.localStorage.getItem(SOURCE_KEY) || '' } catch { return '' }
    }

    function writeStoredSource(value) {
      try {
        if (value) window.localStorage.setItem(SOURCE_KEY, value)
        else window.localStorage.removeItem(SOURCE_KEY)
      } catch { /* private mode */ }
    }

    const store = {
      snapshot: { status: 'loading', data: null, error: null, lastFetchAt: 0 },
      listeners: new Set(),
    }
    let requestSeq = 0

    function publish(patch) {
      store.snapshot = { ...store.snapshot, ...patch }
      for (const listener of store.listeners) listener()
    }

    function subscribeStore(listener) {
      store.listeners.add(listener)
      return () => store.listeners.delete(listener)
    }

    function getStoreSnapshot() {
      return store.snapshot
    }

    async function loadState(options = {}) {
      const seq = ++requestSeq
      const params = new URLSearchParams()
      const source = options.source || readStoredSource()
      if (source) params.set('source', source)
      if (options.force) params.set('refresh', '1')
      const url = STATE_ROUTE + (params.toString() ? `?${params.toString()}` : '')
      try {
        const response = await fetch(url, {
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'x-dsh-pocket-money-client': 'web' },
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const data = await response.json().catch(() => null)
        if (seq !== requestSeq) return data
        if (!data || data.ok !== true) throw new Error('state')
        if (data.activeSourceId) writeStoredSource(data.activeSourceId)
        publish({ status: 'ready', data, error: null, lastFetchAt: Date.now() })
        return data
      } catch {
        if (seq !== requestSeq) return null
        publish({ status: store.snapshot.data ? 'stale' : 'error', error: 'UNAVAILABLE' })
        return null
      }
    }

    // ---- sidebar layout bridge (footer action -> shell overlay rail dot) ----
    //
    // The footer slot reports whether the sidebar is wide. In wide mode the
    // measured brand anchor drives the overlay position; in rail mode the brand
    // row is gone, so the dot must remain a real, keyboard-accessible button at
    // the bottom-left rather than an inert visual indicator.

    let layoutWide = null
    const layoutListeners = new Set()

    function setLayoutWide(value) {
      if (layoutWide === value) return
      layoutWide = value
      for (const listener of layoutListeners) listener()
    }

    function subscribeLayout(listener) {
      layoutListeners.add(listener)
      return () => layoutListeners.delete(listener)
    }

    function getLayoutWide() {
      return layoutWide
    }

    // The native brand row is a New Session button wrapped in aria-hidden.
    // The brand slot therefore renders the official wordmark plus a tiny
    // measurement anchor; the real trigger lives in shell.overlay and is
    // positioned over that anchor, so it stays clickable and accessible.
    let brandAnchor = null
    const brandAnchorListeners = new Set()

    function setBrandAnchor(next) {
      const previous = brandAnchor
      if (previous === next) return
      if (previous && next && previous.left === next.left && previous.top === next.top) return
      brandAnchor = next
      for (const listener of brandAnchorListeners) listener()
    }

    function subscribeBrandAnchor(listener) {
      brandAnchorListeners.add(listener)
      return () => brandAnchorListeners.delete(listener)
    }

    function getBrandAnchorSnapshot() {
      return brandAnchor
    }

    function useNow(intervalMs) {
      const [now, setNow] = useState(() => Date.now())
      useEffect(() => {
        const tick = () => setNow(Date.now())
        const timer = window.setInterval(tick, intervalMs)
        const onVisibility = () => { if (!document.hidden) tick() }
        document.addEventListener('visibilitychange', onVisibility)
        return () => {
          window.clearInterval(timer)
          document.removeEventListener('visibilitychange', onVisibility)
        }
      }, [intervalMs])
      return now
    }

    function themeOf(props) {
      const useTheme = typeof props?.useTheme === 'function'
        ? props.useTheme
        : (selector) => selector({ active: { colorScheme: 'dark' } })
      return useTheme((snapshot) => snapshot?.active?.colorScheme || 'dark') || 'dark'
    }

    // ---- styles ------------------------------------------------------------
    //
    // Every class uses the plugin-owned `pm-` prefix and DSH theme tokens
    // (--dsw-* / --dsh-*) so light/dark themes and future host theme changes do
    // not require patching DSH's global CSS or collide with other plugins. The
    // state dot keeps fixed peak/off-peak colors; the balance color is mixed
    // from the theme tokens and intentionally never used as an alert color.

    const STYLE_ID = 'dsh-pocket-money/client.css'
    const CSS = `
      .pm-brand-trigger{position:fixed;z-index:2;display:inline-flex;align-items:center;gap:4px;flex:none;box-sizing:border-box;height:24px;margin:0;padding:0 4px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;font-family:inherit;color:var(--dsw-alias-label-secondary);cursor:pointer}
      .pm-brand-trigger:hover,.pm-brand-trigger[aria-expanded='true']{background:var(--dsw-alias-interactive-bg-hover)}
      .pm-brand-trigger:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}
      .pm-brand-amount{display:inline-block;font-size:12px;font-weight:600;line-height:20px;font-variant-numeric:tabular-nums;letter-spacing:.01em;white-space:nowrap;color:var(--dsw-alias-label-secondary);color:color-mix(in srgb,var(--dsw-alias-label-secondary),var(--pm-target,#ffffff) var(--pm-mix,0%))}
      .pm-dot{position:relative;flex:none;align-self:center;width:6px;height:6px;border-radius:999px;background:#f59e0b;box-shadow:0 0 0 1px rgba(0,0,0,.2),0 0 6px 1px rgba(245,158,11,.55);cursor:help;animation:pmPulse 2.4s ease-in-out infinite;transition:background .25s ease,box-shadow .25s ease}
      .pm-dot::before{content:'';position:absolute;inset:-4px;border-radius:999px}
      .pm-dot[data-phase='off-peak']{background:#22c55e;box-shadow:0 0 0 1px rgba(0,0,0,.2),0 0 6px 1px rgba(34,197,94,.45);animation:none}
      .pm-dot:hover{box-shadow:0 0 0 1px rgba(0,0,0,.2),0 0 9px 2px rgba(245,158,11,.75)}
      .pm-dot[data-phase='off-peak']:hover{box-shadow:0 0 0 1px rgba(0,0,0,.2),0 0 9px 2px rgba(34,197,94,.65)}
      @keyframes pmPulse{0%,100%{opacity:1}50%{opacity:.5}}
      .pm-rail-trigger{width:24px;padding:0;justify-content:center}
      .pm-brand-trigger .pm-dot{cursor:pointer}
      @media (prefers-reduced-motion: reduce){.pm-dot{animation:none}}
      .pm-panel{position:fixed;z-index:1100;box-sizing:border-box;padding:12px;border:0;border-radius:var(--dsw-radius-lg);background:var(--dsw-specific-menu);backdrop-filter:var(--dsw-menu-backdrop-filter);--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);box-shadow:var(--dsw-elevation-prominent);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:20px;text-align:left;white-space:normal;overflow-x:hidden;overflow-y:auto;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}
      .pm-panel-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px}
      .pm-account-btn{display:inline-flex;align-items:center;gap:4px;min-width:0;max-width:100%;padding:2px 5px;margin:-2px -5px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-weight:500;line-height:20px;cursor:pointer}
      .pm-account-btn:hover,.pm-account-btn[aria-expanded='true']{background:var(--dsw-alias-interactive-bg-hover)}
      .pm-account-btn:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}
      .pm-account-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pm-chevron{flex:none;font-size:10px;line-height:1;color:var(--dsw-alias-label-tertiary);transition:transform .15s ease}
      .pm-account-btn[aria-expanded='true'] .pm-chevron{transform:rotate(180deg)}
      .pm-topup{flex:none;display:inline-flex;align-items:center;height:24px;padding:0 9px;border-radius:var(--dsw-radius-sm);border:.5px solid var(--dsw-alias-border-l3);background:0 0;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:20px;text-decoration:none;white-space:nowrap}
      .pm-topup:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
      .pm-topup:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}
      .pm-panel-rule{border-top:.5px solid var(--dsw-alias-border-l2);margin:8px 0}
      .pm-peak-row{display:flex;align-items:flex-start;gap:6px;color:var(--dsw-alias-label-secondary);font-weight:500}
      .pm-peak-dot{flex:none;width:6px;height:6px;margin-top:6px;border-radius:999px;background:#22c55e;box-shadow:0 0 0 1px rgba(0,0,0,.2),0 0 6px 1px rgba(34,197,94,.45)}
      .pm-peak-row[data-phase='peak'] .pm-peak-dot{background:#f59e0b;box-shadow:0 0 0 1px rgba(0,0,0,.2),0 0 6px 1px rgba(245,158,11,.55)}
      .pm-peak-main{flex:1;min-width:0}
      .pm-peak-headline{min-width:0;line-height:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-peak-countdown{margin-top:1px;font-size:11px;line-height:16px;font-weight:400;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;white-space:nowrap}
      .pm-peak-rule{margin-top:4px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-peak-warning{margin-top:2px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}
      .pm-panel-total{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:4px;color:var(--dsw-alias-label-primary);font-weight:500}
      .pm-panel-total-value{font-size:13px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
      .pm-dl{display:grid;grid-template-columns:minmax(68px,auto) minmax(0,1fr);gap:4px 12px;margin:0;color:var(--dsw-alias-label-tertiary)}
      .pm-dl dt,.pm-dl dd{margin:0;min-width:0}
      .pm-dl dd{text-align:right;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
      .pm-source-menu{display:flex;flex-direction:column;gap:1px;margin:0 0 6px}
      .pm-source-item{display:flex;align-items:center;gap:6px;width:100%;box-sizing:border-box;padding:4px 6px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;text-align:left;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-source-item:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .pm-source-check{width:12px;flex:none;color:var(--dsw-alias-brand-primary)}
      .pm-source-text{min-width:0;overflow:hidden;text-overflow:ellipsis}
      .pm-panel-note{margin-top:6px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}
      .pm-panel-foot{display:flex;justify-content:space-between;align-items:flex-end;gap:8px;margin-top:6px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}
      .pm-panel-estimate{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pm-cost-anchor{order:1;display:inline-flex;min-width:0;font-size:calc(var(--dsh-content-font-size-secondary,13px) - 1px);line-height:calc(20px + var(--dsh-content-font-delta-secondary,0px))}
      .pm-cost-pill{display:inline-flex;align-items:center;gap:6px;box-sizing:border-box;max-width:100%;padding:1px 8px;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-tertiary);font:inherit;font-variant-numeric:tabular-nums;line-height:inherit;white-space:nowrap;cursor:pointer}
      .pm-cost-pill svg{width:14px;height:14px;flex:none}
      .pm-cost-pill:hover,.pm-cost-pill[aria-expanded='true']{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}
      .pm-cost-pill:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}
      .pm-cost-value{display:inline-flex;align-items:center;gap:3px;line-height:1}
      .pm-cost-approx{display:inline-flex;align-items:center;justify-content:center;font-size:12px;line-height:1;transform:translateY(-.5px)}
      .pm-cost-number{display:inline-flex;align-items:center;line-height:1;font-variant-numeric:tabular-nums}
      .pm-cost-panel{position:fixed;z-index:1100;box-sizing:border-box;padding:12px;border:0;border-radius:var(--dsw-radius-lg);background:var(--dsw-specific-menu);backdrop-filter:var(--dsw-menu-backdrop-filter);--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);box-shadow:var(--dsw-elevation-prominent);font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow-x:hidden;overflow-y:auto;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}
      .pm-cost-title{display:flex;justify-content:space-between;gap:16px;margin-bottom:6px;color:var(--dsw-alias-label-primary);font-weight:500}
      .pm-cost-title-label{display:inline-flex;align-items:center;gap:6px;min-width:0}
      .pm-cost-title-label svg{width:14px;height:14px;flex:none}
      .pm-cost-title-value{font-variant-numeric:tabular-nums;white-space:nowrap}
      .pm-cost-rule{border-top:.5px solid var(--dsw-alias-border-l2);margin-bottom:8px}
      .pm-cost-rows{display:flex;flex-direction:column;gap:1px;max-height:112px;overflow-y:auto;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}
      .pm-cost-row{display:flex;justify-content:space-between;gap:16px;padding:1px 0}
      .pm-cost-row-label{min-width:0;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pm-cost-row-value{flex:none;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;white-space:nowrap}
      .pm-cost-empty{padding:4px 0;color:var(--dsw-alias-label-tertiary)}
      .pm-cost-note{margin-top:6px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}
    `

    function installStyles() {
      if (typeof document === 'undefined' || !document.head) return () => {}
      const existing = document.querySelector(`style[data-plugin-css="${STYLE_ID}"]`)
      if (existing !== null) return () => {}
      const tag = document.createElement('style')
      tag.dataset.plugin = 'dsh-pocket-money'
      tag.dataset.pluginCss = STYLE_ID
      tag.textContent = CSS
      document.head.appendChild(tag)
      return () => { tag.remove() }
    }

    // ---- icons -------------------------------------------------------------

    function CoinIcon() {
      return h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, fill: 'none', 'aria-hidden': true, focusable: 'false' },
        h('circle', { cx: 8, cy: 8, r: 7, stroke: 'currentColor', strokeWidth: 1.35 }),
        h('path', {
          d: 'M8 3.8v8.4M10.7 5.8c-.6-.6-1.6-1-2.7-1-1.5 0-2.6.7-2.6 1.8 0 2.5 5.3 1.2 5.3 3.7 0 1.1-1.1 1.9-2.7 1.9-1.1 0-2.1-.4-2.8-1',
          stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round', strokeLinejoin: 'round',
        }))
    }

    // ---- top brand widget: breathing light + balance -------------------------

    function LayoutBridge(props) {
      const wide = props.wide !== false
      useEffect(() => {
        setLayoutWide(wide)
        return () => setLayoutWide(null)
      }, [wide])
      return null
    }

    function BrandAnchor() {
      const ref = useRef(null)
      useLayoutEffect(() => {
        const node = ref.current
        if (!node) return undefined
        const measure = () => {
          const rect = node.getBoundingClientRect()
          if (rect.width === 0 && rect.height === 0) {
            setBrandAnchor(null)
            return
          }
          setBrandAnchor({ left: Math.round(rect.right), top: Math.round(rect.top) })
        }
        measure()
        let observer
        if (typeof ResizeObserver === 'function') {
          observer = new ResizeObserver(measure)
          observer.observe(node)
          if (node.parentElement) observer.observe(node.parentElement)
        }
        window.addEventListener('resize', measure)
        return () => {
          if (observer) observer.disconnect()
          window.removeEventListener('resize', measure)
          setBrandAnchor(null)
        }
      }, [])
      return h(React.Fragment, null,
        typeof BrandWordmark === 'function' ? h(BrandWordmark, { includeMark: false }) : null,
        h('span', {
          ref,
          'data-pm-brand-anchor': '',
          'aria-hidden': true,
          style: { display: 'inline-block', width: 0, height: 24, verticalAlign: 'middle' },
        }),
      )
    }

    function UnifiedPanel(props) {
      const {
        t, panelRef, box, data, snapshot, peak, sources, active, balance, ready,
        amountText, currency, accountMenuOpen, setAccountMenuOpen, chooseSource,
        onPanelEnter, onPanelLeave,
      } = props
      const wallets = ready && Array.isArray(balance.wallets) && balance.wallets.length > 0
        ? balance.wallets
        : (ready ? [{ currency, toppedUp: balance.toppedUp, granted: balance.granted, total: balance.total }] : [])
      const balanceError = !data
        ? (snapshot.error ? t('balance.unavailable') : '')
        : (balance?.status === 'failed' ? t('balance.unavailable') : (!sources.length ? t('balance.signedOut') : ''))
      const noteToday = usageNote(data?.usage?.today, t)
      const noteMonth = usageNote(data?.usage?.month, t)
      const usageNotes = []
      if (noteToday) usageNotes.push(noteToday)
      if (noteMonth && noteMonth !== noteToday) usageNotes.push(noteMonth)
      const footnote = balanceError || usageNotes.join(' · ') || (balance?.stale ? t('balance.stale') : '')
      const updatedText = balance?.updatedAt ? t('updated', { time: clockTime(balance.updatedAt) }) : t('updatedNever')
      const topUpUrl = typeof data?.links?.topUpUrl === 'string' ? data.links.topUpUrl : ''
      return h('div', {
        ref: panelRef,
        className: 'pm-panel',
        role: 'dialog',
        'aria-label': t('panel.title'),
        style: box || { width: PANEL_WIDTH, left: 12, top: 12, maxHeight: 400 },
        onMouseEnter: onPanelEnter,
        onMouseLeave: onPanelLeave,
      },
        h('div', { className: 'pm-panel-head' },
          h('button', {
            type: 'button',
            className: 'pm-account-btn',
            'aria-haspopup': 'menu',
            'aria-expanded': accountMenuOpen,
            'aria-label': t('account.switchAria'),
            onClick: () => setAccountMenuOpen(!accountMenuOpen),
          },
            h('span', { className: 'pm-account-name' }, sourceLabel(active, t)),
            h('span', { className: 'pm-chevron', 'aria-hidden': true }, '▾'),
          ),
          topUpUrl !== ''
            ? h('a', {
                className: 'pm-topup',
                href: topUpUrl,
                target: '_blank',
                rel: 'noopener noreferrer',
                referrerPolicy: 'no-referrer',
                title: t('topUp'),
              }, t('topUp'))
            : null,
        ),
        accountMenuOpen ? h('div', { className: 'pm-source-menu', role: 'menu', 'aria-label': t('account.switch') },
          sources.length > 0
            ? sources.map((source) => h('button', {
                key: source.id,
                type: 'button',
                role: 'menuitemradio',
                'aria-checked': source.id === data?.activeSourceId,
                className: 'pm-source-item',
                onClick: () => chooseSource(source.id),
              },
                h('span', { className: 'pm-source-check' }, source.id === data?.activeSourceId ? '✓' : ''),
                h('span', { className: 'pm-source-text' }, sourceLabel(source, t)),
              ))
            : h('div', { className: 'pm-panel-note' }, t('source.none')),
        ) : null,
        h('div', { className: 'pm-panel-rule' }),
        h('div', { className: 'pm-peak-row', 'data-phase': peak.peak ? 'peak' : 'off-peak' },
          h('span', { className: 'pm-peak-dot', 'aria-hidden': true }),
          h('div', { className: 'pm-peak-main' },
            h('div', { className: 'pm-peak-headline' }, peak.status),
            h('div', { className: 'pm-peak-countdown' }, t('peak.remaining', { remaining: peak.remaining })),
          ),
        ),
        h('div', { className: 'pm-peak-rule' }, peak.ruleText),
        peak.warning ? h('div', { className: 'pm-peak-warning' }, peak.warning) : null,
        h('div', { className: 'pm-panel-rule' }),
        h('div', { className: 'pm-panel-total' },
          h('span', null, t('balance.title')),
          h('span', { className: 'pm-panel-total-value' }, amountText),
        ),
        wallets.length > 0 ? h('dl', { className: 'pm-dl' },
          wallets.flatMap((wallet) => {
            const suffix = wallets.length > 1 ? ` (${wallet.currency})` : ''
            return [
              h('dt', { key: `topped-${wallet.currency}` }, `${t('balance.toppedUp')}${suffix}`),
              h('dd', { key: `topped-value-${wallet.currency}` }, formatMoney(wallet.toppedUp, wallet.currency, false)),
              h('dt', { key: `granted-${wallet.currency}` }, `${t('balance.granted')}${suffix}`),
              h('dd', { key: `granted-value-${wallet.currency}` }, formatMoney(wallet.granted, wallet.currency, false)),
            ]
          })) : null,
        h('div', { className: 'pm-panel-rule' }),
        h('dl', { className: 'pm-dl' },
          h('dt', null, t('usage.today')),
          h('dd', null, usageText(data?.usage?.today)),
          h('dt', null, t('usage.month')),
          h('dd', null, usageText(data?.usage?.month)),
        ),
        footnote ? h('div', { className: 'pm-panel-note' }, footnote) : null,
        h('div', { className: 'pm-panel-foot' },
          h('span', { className: 'pm-panel-estimate' }, t('estimate.note')),
          h('span', null, updatedText),
        ),
      )
    }

    function BrandMoney(props) {
      const t = props.t
      const scheme = themeOf(props)
      const snapshot = useSyncExternalStore(subscribeStore, getStoreSnapshot, getStoreSnapshot)
      const anchor = useSyncExternalStore(subscribeBrandAnchor, getBrandAnchorSnapshot, getBrandAnchorSnapshot)
      const wide = useSyncExternalStore(subscribeLayout, getLayoutWide, () => null)
      // The interactive trigger cannot live inside the official brand slot: that
      // slot is wrapped in the aria-hidden New Session button. Measure an anchor
      // there and render an accessible overlay button; when the sidebar is
      // collapsed there is no anchor, so fall back to the bottom-left rail button.
      const mode = anchor !== null ? 'brand' : (wide === false ? 'rail' : null)
      const modeRef = useRef(mode)
      const data = snapshot.data
      const now = useNow(15_000)
      const triggerRef = useRef(null)
      const panelRef = useRef(null)
      const closeTimerRef = useRef(null)
      const panelHoverRef = useRef(false)
      const pinnedRef = useRef(false)
      const pointerRef = useRef(null)
      const [pinned, setPinned] = useState(false)
      const [preview, setPreview] = useState(false)
      const [accountMenuOpen, setAccountMenuOpen] = useState(false)
      const [box, setBox] = useState(null)
      const [pointer, setPointer] = useState(null)
      const panelOpen = pinned || preview
      const pollMs = data?.pollMs || 60_000

      useEffect(() => {
        pinnedRef.current = pinned
      }, [pinned])

      useEffect(() => {
        void loadState()
        const onFocus = () => { void loadState() }
        const onVisibility = () => { if (document.visibilityState === 'visible') void loadState() }
        window.addEventListener('focus', onFocus)
        document.addEventListener('visibilitychange', onVisibility)
        const timer = window.setInterval(() => {
          if (document.visibilityState === 'visible') void loadState()
        }, pollMs)
        return () => {
          window.removeEventListener('focus', onFocus)
          document.removeEventListener('visibilitychange', onVisibility)
          window.clearInterval(timer)
        }
      }, [pollMs])

      useEffect(() => () => {
        if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current)
      }, [])

      const clearCloseTimer = () => {
        if (closeTimerRef.current !== null) {
          window.clearTimeout(closeTimerRef.current)
          closeTimerRef.current = null
        }
      }

      // Preview follows the pointer while unpinned so it opens beside the cursor
      // instead of a fixed screen edge; clicking pins the last position and freezes
      // following. Keyboard activation has no pointer coordinates, so the layout
      // effect falls back to the trigger anchor when pointerRef is empty.
      const trackPointer = (event) => {
        if (!event || typeof event.clientX !== 'number' || typeof event.clientY !== 'number') return
        const x = Math.round(event.clientX)
        const y = Math.round(event.clientY)
        if (x <= 0 && y <= 0) return
        const previous = pointerRef.current
        if (previous && Math.abs(previous.x - x) < 4 && Math.abs(previous.y - y) < 4) return
        pointerRef.current = { x, y }
        setPointer(pointerRef.current)
      }

      const closePanel = () => {
        clearCloseTimer()
        panelHoverRef.current = false
        pinnedRef.current = false
        pointerRef.current = null
        setPinned(false)
        setPreview(false)
        setAccountMenuOpen(false)
        setPointer(null)
      }

      useEffect(() => {
        if (mode === null || modeRef.current !== mode) closePanel()
        modeRef.current = mode
      }, [mode])

      const openPreview = (event) => {
        trackPointer(event)
        clearCloseTimer()
        setPreview(true)
        if (Date.now() - (snapshot.lastFetchAt || 0) > 15_000) void loadState({ force: true })
      }

      const schedulePreviewClose = () => {
        clearCloseTimer()
        if (pinnedRef.current) return
        closeTimerRef.current = window.setTimeout(() => {
          closeTimerRef.current = null
          if (!pinnedRef.current && !panelHoverRef.current) setPreview(false)
        }, 220)
      }

      const onPanelEnter = () => {
        panelHoverRef.current = true
        clearCloseTimer()
      }

      const onPanelLeave = () => {
        panelHoverRef.current = false
        if (!pinnedRef.current) {
          setPreview(false)
          setAccountMenuOpen(false)
        }
      }

      // Hover closes after a short grace period so the pointer can travel into
      // the panel. A click pins it; a second trigger click, an outside pointerdown,
      // or Escape closes it even while pinned. The outside listener is registered
      // only while the panel is open and in capture phase, so portaled panel
      // children still count as inside and no global pointer trap remains.
      const onTriggerClick = (event) => {
        trackPointer(event)
        clearCloseTimer()
        panelHoverRef.current = false
        if (pinnedRef.current) {
          pinnedRef.current = false
          setPinned(false)
          setPreview(false)
          setAccountMenuOpen(false)
        } else {
          pinnedRef.current = true
          setPinned(true)
          setPreview(false)
          if (Date.now() - (snapshot.lastFetchAt || 0) > 15_000) void loadState({ force: true })
        }
      }

      const onTriggerMove = (event) => {
        if (!pinnedRef.current) trackPointer(event)
      }

      useLayoutEffect(() => {
        if (!panelOpen) {
          setBox(null)
          return undefined
        }
        const update = () => {
          const trigger = triggerRef.current
          if (!trigger) return
          const viewportWidth = window.innerWidth
          const viewportHeight = window.innerHeight
          const margin = 12
          const gap = 12
          const width = Math.min(PANEL_WIDTH, viewportWidth - margin * 2)
          const activePointer = pointerRef.current
          if (activePointer) {
            const panel = panelRef.current
            const naturalHeight = panel ? (panel.scrollHeight || panel.offsetHeight) : 0
            const fittedHeight = Math.min(Math.max(naturalHeight, 160), 430, viewportHeight - margin * 2)
            let left = activePointer.x + gap
            if (left + width + margin > viewportWidth) left = activePointer.x - width - gap
            left = Math.max(margin, Math.min(left, viewportWidth - width - margin))
            let top = activePointer.y + gap
            if (top + fittedHeight + margin > viewportHeight) top = activePointer.y - fittedHeight - gap
            top = Math.max(margin, Math.min(top, viewportHeight - fittedHeight - margin))
            const maxHeight = Math.max(160, Math.min(430, viewportHeight - top - margin))
            setBox({ left: Math.round(left), top: Math.round(top), width, maxHeight })
            return
          }
          const rect = trigger.getBoundingClientRect()
          if (mode === 'rail') {
            const left = Math.max(margin, Math.min(rect.left, viewportWidth - width - margin))
            setBox({
              left,
              bottom: Math.max(margin, viewportHeight - rect.top + 8),
              width,
              maxHeight: Math.max(160, Math.min(430, rect.top - 20)),
            })
            return
          }
          const left = Math.max(margin, Math.min(rect.right - width, viewportWidth - width - margin))
          const top = Math.max(margin, Math.min(rect.bottom + 8, viewportHeight - 200))
          const maxHeight = Math.max(160, Math.min(430, viewportHeight - top - margin))
          setBox({ left, top, width, maxHeight })
        }
        update()
        window.addEventListener('resize', update)
        window.addEventListener('scroll', update, true)
        return () => {
          window.removeEventListener('resize', update)
          window.removeEventListener('scroll', update, true)
        }
      }, [panelOpen, mode, anchor, pointer, accountMenuOpen])

      useEffect(() => {
        if (!panelOpen) return undefined
        const onPointer = (event) => {
          if (triggerRef.current && triggerRef.current.contains(event.target)) return
          if (panelRef.current && panelRef.current.contains(event.target)) return
          closePanel()
        }
        const onKey = (event) => {
          if (event.key === 'Escape') closePanel()
        }
        document.addEventListener('pointerdown', onPointer, true)
        document.addEventListener('keydown', onKey)
        return () => {
          document.removeEventListener('pointerdown', onPointer, true)
          document.removeEventListener('keydown', onKey)
        }
      }, [panelOpen])

      const sources = Array.isArray(data?.sources) ? data.sources : []
      const active = sources.find((source) => source.id === data?.activeSourceId) || null
      const balance = data?.balance || null
      const ready = Boolean(balance && balance.status === 'ready')
      const amount = ready && Number.isFinite(Number(balance.total)) ? Number(balance.total) : null
      const currency = balance?.currency || 'CNY'
      const amountText = amount === null ? '—' : formatMoney(amount, currency, false)
      const peak = peakTexts(now, data, t)
      const base = Number(data?.color?.base) > 0 ? Number(data.color.base) : 10
      const step = Number(data?.color?.step) > 0 ? Number(data.color.step) : 0.5
      const progress = amount === null ? 0 : colorProgress(amount, base, step)
      const mix = `${Math.round(progress * 1000) / 10}%`
      const target = scheme === 'light' ? '#111111' : '#ffffff'
      const triggerLabel = `${sourceLabel(active, t)} ${amountText} · ${t('trigger.aria')}`

      const chooseSource = (id) => {
        writeStoredSource(id)
        setAccountMenuOpen(false)
        void loadState({ force: true, source: id })
      }

      if (mode === null) return null

      return h(React.Fragment, null,
        h('button', {
          ref: triggerRef,
          type: 'button',
          className: mode === 'rail' ? 'pm-brand-trigger pm-rail-trigger' : 'pm-brand-trigger',
          'data-pm-brand-trigger': mode === 'brand' ? '' : undefined,
          'data-pm-rail-trigger': mode === 'rail' ? '' : undefined,
          // The official wordmark's visible midline sits one CSS pixel below
          // the 24px brand slot box at the current font metrics. Nudge the
          // brand trigger down so the dot and amount share that brand line.
          style: mode === 'brand'
            ? { left: `${anchor.left}px`, top: `${anchor.top + 1}px` }
            : { left: '15px', bottom: '11px' },
          'aria-haspopup': 'dialog',
          'aria-expanded': panelOpen,
          'aria-label': triggerLabel,
          onClick: onTriggerClick,
          onMouseEnter: openPreview,
          onMouseMove: onTriggerMove,
          onMouseLeave: schedulePreviewClose,
        },
          h('span', {
            className: 'pm-dot',
            'data-phase': peak.peak ? 'peak' : 'off-peak',
            'aria-hidden': true,
          }),
          mode === 'brand'
            ? h('span', { className: 'pm-brand-amount', style: { '--pm-target': target, '--pm-mix': mix } }, amountText)
            : null,
        ),
        panelOpen ? ReactDOM.createPortal(h(UnifiedPanel, {
          t,
          panelRef,
          box,
          data,
          snapshot,
          peak,
          sources,
          active,
          balance,
          ready,
          amountText,
          currency,
          accountMenuOpen,
          setAccountMenuOpen,
          chooseSource,
          onPanelEnter,
          onPanelLeave,
        }), document.body) : null,
      )
    }

    // ---- bottom cost: appended after the native stats bar -------------------

    function BottomCost(props) {
      const t = props.t
      const sessionId = props.sessionId
      const useProjection = props.useProjection
      const usage = typeof useProjection === 'function' ? useProjection('tokenUsage') : undefined
      const usageStamp = usage
        ? `${usage.uncachedInputTokens || 0}:${usage.cacheReadTokens || 0}:${usage.cacheWriteTokens || 0}:${usage.outputTokens || 0}`
        : ''
      const [costData, setCostData] = useState(null)
      const [failed, setFailed] = useState(false)
      const [stale, setStale] = useState(false)
      const [open, setOpen] = useState(false)
      const [box, setBox] = useState(null)
      const rootRef = useRef(null)
      const triggerRef = useRef(null)
      const panelRef = useRef(null)

      // Conversation cost is session-scoped. Clear data, failure, stale and popup
      // state before the next fetch so the previous conversation's amount cannot
      // flash, or be mistaken for the new conversation, while the request runs.
      useEffect(() => {
        setCostData(null)
        setFailed(false)
        setStale(false)
        setOpen(false)
      }, [sessionId])

      useEffect(() => {
        if (!sessionId) return undefined
        let cancelled = false
        const timers = []
        // A failed refresh keeps the last successful value only for this session
        // and marks it stale; the popup shows that provenance. Switching sessions
        // resets the component above, so a stale amount can never cross sessions.
        const fetchCost = async () => {
          try {
            const response = await fetch(`${SESSION_ROUTE}?sessionId=${encodeURIComponent(sessionId)}`, {
              credentials: 'same-origin',
              cache: 'no-store',
              headers: { 'x-dsh-pocket-money-client': 'web' },
            })
            const payload = await response.json().catch(() => null)
            if (cancelled) return
            if (payload && payload.ok) {
              setCostData(payload)
              setFailed(false)
              setStale(false)
            } else {
              setFailed(true)
              setStale(true)
            }
          } catch {
            if (!cancelled) {
              setFailed(true)
              setStale(true)
            }
          }
        }
        void fetchCost()
        timers.push(window.setTimeout(() => { void fetchCost(); void loadState({ force: true }) }, 2_500))
        timers.push(window.setTimeout(() => { void fetchCost(); void loadState({ force: true }) }, 9_000))
        const onFocus = () => { void fetchCost() }
        const onVisibility = () => { if (document.visibilityState === 'visible') void fetchCost() }
        window.addEventListener('focus', onFocus)
        document.addEventListener('visibilitychange', onVisibility)
        return () => {
          cancelled = true
          for (const timer of timers) window.clearTimeout(timer)
          window.removeEventListener('focus', onFocus)
          document.removeEventListener('visibilitychange', onVisibility)
        }
      }, [sessionId, usageStamp])

      // Clicks inside the portaled popup must not close it; only an outside
      // pointerdown or Escape does. The listeners exist only while the popup is
      // open, so they cannot interfere with other DSH overlays.
      useEffect(() => {
        if (!open) return undefined
        const onPointer = (event) => {
          if (panelRef.current && panelRef.current.contains(event.target)) return
          if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false)
        }
        const onKey = (event) => { if (event.key === 'Escape') setOpen(false) }
        document.addEventListener('pointerdown', onPointer, true)
        document.addEventListener('keydown', onKey)
        return () => {
          document.removeEventListener('pointerdown', onPointer, true)
          document.removeEventListener('keydown', onKey)
        }
      }, [open])

      useLayoutEffect(() => {
        if (!open) {
          setBox(null)
          return undefined
        }
        const update = () => {
          const node = triggerRef.current
          if (!node) return
          const rect = node.getBoundingClientRect()
          const width = Math.min(264, window.innerWidth - 24)
          const left = Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 12))
          const spaceAbove = rect.top - 12
          const below = spaceAbove < 180
          const maxHeight = Math.max(120, Math.min(232, below ? window.innerHeight - rect.bottom - 16 : spaceAbove - 8))
          setBox(below
            ? { left, top: rect.bottom + 8, width, maxHeight }
            : { left, bottom: window.innerHeight - rect.top + 8, width, maxHeight })
        }
        update()
        window.addEventListener('resize', update)
        window.addEventListener('scroll', update, true)
        return () => {
          window.removeEventListener('resize', update)
          window.removeEventListener('scroll', update, true)
        }
      }, [open])

      if (!sessionId) return null

      const total = costData && Number.isFinite(Number(costData.total)) ? Number(costData.total) : null
      const hasData = total !== null
      const unavailable = failed && !hasData
      const costText = total === null ? (failed ? '—' : '…') : (total === 0 ? '¥0.00' : formatCost(total, true))
      const numberText = total === null ? (failed ? '—' : '…') : (total === 0 ? '¥0.00' : formatCost(total, false))
      const showApprox = total !== null && total > 0
      const rows = Array.isArray(costData?.rows) ? costData.rows : []
      const panelTitle = t('session.title')
      const triggerLabel = unavailable
        ? t('session.unavailable')
        : (total === null
            ? t('session.loading')
            : t('session.aria', { amount: costText }) + (stale ? ` · ${t('session.stale')}` : ''))
      const partialNote = costData?.partial && Array.isArray(costData.unknownModels) && costData.unknownModels.length > 0
        ? t('session.partial', { models: costData.unknownModels.join(', ') })
        : ''
      const note = [stale && hasData ? t('session.stale') : '', partialNote, t('session.note')]
        .filter(Boolean)
        .join(' · ')

      return h('span', { className: 'pm-cost-anchor', ref: rootRef },
        h('button', {
          ref: triggerRef,
          type: 'button',
          className: 'pm-cost-pill',
          'data-pm-cost': '',
          'aria-haspopup': 'dialog',
          'aria-expanded': open,
          'aria-label': triggerLabel,
          title: triggerLabel,
          onClick: () => {
            setOpen((value) => !value)
            if (!open) void loadState({ force: true })
          },
        },
          h(CoinIcon),
          h('span', { className: 'pm-cost-value' },
            showApprox ? h('span', { className: 'pm-cost-approx', 'aria-hidden': true }, '≈') : null,
            h('span', { className: 'pm-cost-number' }, numberText),
          ),
        ),
        open ? ReactDOM.createPortal(h('div', {
          ref: panelRef,
          className: 'pm-cost-panel',
          role: 'dialog',
          'aria-label': panelTitle,
          style: box || { width: 264, left: 12, bottom: 48, maxHeight: 220 },
        },
          h('div', { className: 'pm-cost-title' },
            h('span', { className: 'pm-cost-title-label' }, h(CoinIcon), panelTitle),
            h('span', { className: 'pm-cost-title-value' }, costText),
          ),
          h('div', { className: 'pm-cost-rule' }),
          rows.length > 0
            ? h('div', { className: 'pm-cost-rows' },
                rows.map((row) => h('div', {
                  key: row.turn,
                  className: 'pm-cost-row',
                  title: `${Array.isArray(row.models) ? row.models.join(', ') : ''} · ${row.calls || 0} calls · ${row.tokens || 0} tokens`,
                },
                  h('span', { className: 'pm-cost-row-label' }, t('session.turn', { n: row.turn })),
                  h('span', { className: 'pm-cost-row-value' }, row.priced === false ? t('session.unpriced') : formatCost(row.costEstimate ?? row.cost, true)),
                )))
              : h('div', { className: 'pm-cost-empty' }, unavailable ? t('session.unavailable') : t('session.empty')),
          h('div', { className: 'pm-cost-note' }, note),
        ), document.body) : null,
      )
    }

    // ---- plugin entry ------------------------------------------------------
    //
    // Registration is declarative: slots and dictionaries are owned by the DSH
    // registry, while styles and locale registration are tied to ctx.effect so
    // reloading or disabling the plugin cleans up without touching host DOM.

    const inject = ['slots', 'locale']

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh: ZH, en: EN }), 'dsh-pocket-money: dictionaries')
      ctx.effect(() => installStyles(), 'dsh-pocket-money: styles')
      if (typeof BrandWordmark === 'function') {
        ctx.slots.inject('sidebar.brand.name', () => ctx.slots.register({
          name: 'sidebar.brand.name',
          priority: -2,
          registrant: 'dsh-pocket-money',
        }, BrandAnchor))
      }
      ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
        name: 'sidebar.footer.action',
        id: 'pocket-money-layout',
        order: -100,
      }, LayoutBridge))
      ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay',
        id: 'pocket-money-brand',
        order: 39,
        locale: NS,
      }, BrandMoney))
      ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
        name: 'conversation.composer.dock',
        id: 'pocket-money-cost',
        order: 20,
        locale: NS,
      }, BottomCost))
    }

    return { inject, apply }
  },
})
