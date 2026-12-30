import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const source = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8')

// The browser bundle is a plain script consumed by the module loader; keep the
// interaction, layout, and money-formatting contracts covered without loading React.
test('brand row owns one trigger and one unified panel for light and balance', () => {
  assert.match(source, /sidebar\.brand\.name/)
  assert.match(source, /priority: -2/)
  assert.match(source, /require\('@deepseek-ai\/dsh-client-ui-primitives\/client'\)/)
  assert.match(source, /BrandWordmark = primitives && primitives\.BrandWordmark/)
  assert.match(source, /h\(BrandWordmark, \{ includeMark: false \}\)/)
  assert.match(source, /'data-pm-brand-anchor': ''/)
  assert.match(source, /'data-pm-brand-trigger': mode === 'brand' \? '' : undefined/)
  assert.match(source, /const anchor = useSyncExternalStore\(subscribeBrandAnchor, getBrandAnchorSnapshot, getBrandAnchorSnapshot\)/)
  assert.match(source, /left: `\$\{anchor\.left\}px`, top: `\$\{anchor\.top \+ 1\}px`/)

  assert.match(source, /function BrandAnchor/)
  assert.match(source, /function BrandMoney/)
  assert.match(source, /function UnifiedPanel/)
  assert.match(source, /function LayoutBridge/)
  assert.match(source, /const mode = anchor !== null \? 'brand' : \(wide === false \? 'rail' : null\)/)
  assert.match(source, /pm-rail-trigger/)
  assert.equal(source.includes('function TopWidget'), false)
  assert.equal(source.includes('function RailDot'), false)
  assert.equal(/setBumpKey|setMenuOpen\b|const TOP_WIDTH/.test(source), false)
})

test('hover previews the panel, click pins it, and outside click or Escape closes it', () => {
  assert.match(source, /const panelOpen = pinned \|\| preview/)
  assert.match(source, /onClick: onTriggerClick/)
  assert.match(source, /onMouseEnter: openPreview/)
  assert.match(source, /const onTriggerClick = \(event\) => \{[\s\S]*?if \(pinnedRef\.current\) \{[\s\S]*?setPinned\(false\)/)
  assert.match(source, /closeTimerRef\.current = window\.setTimeout\(\(\) => \{[\s\S]*?220\)/)
  assert.match(source, /if \(triggerRef\.current && triggerRef\.current\.contains\(event\.target\)\) return/)
  assert.match(source, /if \(panelRef\.current && panelRef\.current\.contains\(event\.target\)\) return/)
  assert.match(source, /event\.key === 'Escape'/)
  assert.match(source, /ReactDOM\.createPortal\(h\(UnifiedPanel/)
  assert.match(source, /role: 'dialog'/)
})

test('panel header switches sources, links to official top-up, and places updated time bottom-right', () => {
  assert.match(source, /className: 'pm-account-btn'/)
  assert.match(source, /const \{[\s\S]*?accountMenuOpen, setAccountMenuOpen, chooseSource/)
  assert.match(source, /className: 'pm-source-menu'/)
  assert.match(source, /className: 'pm-source-item'/)
  assert.match(source, /const topUpUrl = typeof data\?\.links\?\.topUpUrl === 'string'/)
  assert.match(source, /href: topUpUrl/)
  assert.match(source, /target: '_blank'/)
  assert.match(source, /rel: 'noopener noreferrer'/)
  assert.match(source, /referrerPolicy: 'no-referrer'/)
  assert.match(source, /className: 'pm-panel-foot'/)
  assert.match(source, /\.pm-panel-foot\{[^}]*justify-content:space-between/)
  assert.match(source, /h\('span', \{ className: 'pm-panel-estimate' \}, t\('estimate\.note'\)\)/)
  assert.match(source, /t\('usage\.today'\)/)
  assert.match(source, /t\('usage\.month'\)/)
  assert.equal(/usage\.total|usage\.allTime|usage\.lifetime/.test(source), false)
})

test('bottom cost separates the approximation mark from the number and keeps icon geometry', () => {
  assert.match(source, /const showApprox = total !== null && total > 0/)
  assert.match(source, /const numberText = total === null \? \(failed \? '—' : '…'\)/)
  assert.match(source, /\.pm-cost-value\{[^}]*display:inline-flex;align-items:center/)
  assert.match(source, /\.pm-cost-approx\{[^}]*line-height:1/)
  assert.match(source, /\.pm-cost-number\{[^}]*line-height:1/)
  assert.match(source, /h\('span', \{ className: 'pm-cost-approx', 'aria-hidden': true \}, '≈'\)/)
  assert.match(source, /h\('circle', \{ cx: 8, cy: 8, r: 7, stroke: 'currentColor', strokeWidth: 1\.35 \}\)/)
  assert.match(source, /className: 'pm-cost-panel'/)
  assert.match(source, /width: 264/)
  assert.match(source, /Math\.min\(232,/)
})

test('peak state and countdown are separate visual lines and stale usage has its own copy', () => {
  assert.match(source, /function peakTexts/)
  assert.match(source, /const status = peak/)
  assert.match(source, /t\('peakStatus', \{ when \}\)/)
  assert.match(source, /t\('offPeakStatus', \{ holiday, when \}\)/)
  assert.match(source, /h\('div', \{ className: 'pm-peak-main' \}/)
  assert.match(source, /h\('div', \{ className: 'pm-peak-countdown' \}, t\('peak\.remaining', \{ remaining: peak\.remaining \}\)\)/)
  assert.match(source, /'usage\.stale': '显示上次获取的用量'/)
  assert.match(source, /if \(usage\.stale\) notes\.push\(t\('usage\.stale'\)\)/)
})

test('hover preview follows the pointer and normal copy stays on one line', () => {
  assert.match(source, /const PANEL_WIDTH = 360/)
  assert.match(source, /const pointerRef = useRef\(null\)/)
  assert.match(source, /const \[pointer, setPointer\] = useState\(null\)/)
  assert.match(source, /onMouseMove: onTriggerMove/)
  assert.match(source, /let left = activePointer\.x \+ gap/)
  assert.match(source, /if \(top \+ fittedHeight \+ margin > viewportHeight\) top = activePointer\.y - fittedHeight - gap/)
  assert.match(source, /'rule': '工作日 \{windows\}（北京时间，节假日除外）'/)
  assert.match(source, /\.pm-peak-rule\{[^}]*white-space:nowrap/)
  assert.match(source, /\.pm-peak-headline\{[^}]*white-space:nowrap/)
})

test('conversation cost resets across sessions, survives stale refreshes, and ignores clicks inside its dialog', () => {
  assert.match(source, /const \[stale, setStale\] = useState\(false\)/)
  assert.match(source, /setCostData\(null\)[\s\S]{0,160}?setOpen\(false\)/)
  assert.match(source, /if \(panelRef\.current && panelRef\.current\.contains\(event\.target\)\) return/)
  assert.match(source, /ref: panelRef,[\s\S]{0,80}?className: 'pm-cost-panel'/)
  assert.match(source, /'session\.stale': '显示上次获取的会话花费'/)
  assert.match(source, /const unavailable = failed && !hasData/)
  assert.match(source, /const note = \[stale && hasData \? t\('session\.stale'\) : '', partialNote, t\('session\.note'\)\]/)
})

test('browser bundle stays within the allowed client import and sends no external requests', () => {
  const imports = [...source.matchAll(/require\(['"](@deepseek-ai\/[^'"]+)['"]\)/g)].map((match) => match[1])
  assert.deepEqual(imports, ['@deepseek-ai/dsh-client-ui-primitives/client'])
  assert.equal(/https?:\/\//.test(source), false)
  assert.match(source, /fetch\(url, \{\s*credentials: 'same-origin',\s*cache: 'no-store',\s*headers: \{ 'x-dsh-pocket-money-client': 'web' \},\s*\}\)/)
  assert.match(source, /fetch\(`\$\{SESSION_ROUTE\}\?sessionId=\$\{encodeURIComponent\(sessionId\)\}`, \{\s*credentials: 'same-origin',\s*cache: 'no-store',\s*headers: \{ 'x-dsh-pocket-money-client': 'web' \},\s*\}\)/)
})

test('plugin registers the brand panel, layout bridge, and bottom cost', () => {
  assert.match(source, /ctx\.slots\.inject\('sidebar\.brand\.name',[\s\S]{0,320}?BrandAnchor\)\)/)
  assert.match(source, /ctx\.slots\.inject\('sidebar\.footer\.action',[\s\S]{0,320}?LayoutBridge\)\)/)
  assert.match(source, /id: 'pocket-money-brand'[\s\S]{0,120}?BrandMoney\)\)/)
  assert.equal(source.includes("id: 'pocket-money-rail'"), false)
  assert.match(source, /ctx\.slots\.inject\('conversation\.composer\.dock',[\s\S]{0,320}?BottomCost\)\)/)
  assert.match(source, /id: 'pocket-money-layout'/)
  assert.equal(source.includes("id: 'pocket-money-balance'"), false)
})
