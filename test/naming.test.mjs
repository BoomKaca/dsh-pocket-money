import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const read = (...parts) => fs.readFileSync(path.join(root, ...parts), 'utf8')

function collect(directory, result = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'dist') continue
    const full = path.join(directory, entry.name)
    if (entry.isDirectory()) collect(full, result)
    else if (entry.isFile()) result.push(full)
  }
  return result
}

// Build the retired identifiers from fragments so this policy test does not
// leave the old brand names in the new tree it is guarding.
const retired = [
  'jing' + 'qian',
  String.fromCodePoint(0x9cb8, 0x94b1),
  'Whale' + ' Money',
  'whale' + '-money',
  'j' + 'q-',
  'Ning' + 'kuil',
]

test('the new name is complete across code, docs, locales and package metadata', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.name, 'dsh-pocket-money')
  assert.equal(pkg.version, '0.2.1')
  assert.equal(pkg.private, true)
  assert.equal(pkg.license, 'MIT')
  assert.equal(pkg.author, 'BoomKaca')
  assert.equal(pkg.repository.url, 'git+https://github.com/BoomKaca/dsh-pocket-money.git')
  assert.equal(pkg.bugs.url, 'https://github.com/BoomKaca/dsh-pocket-money/issues')

  assert.equal(JSON.parse(read('locale', 'zh.json')).meta.title, '零花钱')
  assert.equal(JSON.parse(read('locale', 'en.json')).meta.title, 'Pocket Money')
  assert.match(read('README.md'), /^# 零花钱 · dsh-pocket-money/m)
  assert.match(read('CHANGELOG.md'), /\[0\.2\.1\]/)
  assert.match(read('LICENSE'), /Copyright \(c\) 2026 BoomKaca/)
  assert.match(read('client.js'), /const NS = 'pocket-money'/)
  assert.match(read('client.js'), /dsh-pocket-money\/source/)
  assert.match(read('client.js'), /\.pm-brand-trigger\{/)
  assert.match(read('index.js'), /const ROUTE_STATE = '\/dsh-pocket-money\/api\/state'/)
  assert.match(read('index.js'), /const ROUTE_SESSION = '\/dsh-pocket-money\/api\/session'/)
  assert.match(read('index.js'), /const CLIENT_HEADER = 'x-dsh-pocket-money-client'/)
  assert.match(read('cordis.patch.yml'), /id: pocket-money/)
  assert.match(read('cordis.patch.yml'), /name: dsh-pocket-money/)
})

test('no retired brand or repository identifiers remain in the new tree', () => {
  for (const file of collect(root)) {
    const relative = path.relative(root, file).replaceAll('\\', '/')
    const source = fs.readFileSync(file, 'utf8')
    for (const token of retired) {
      assert.equal(source.includes(token), false, `${relative} still contains a retired identifier`)
    }
  }
})
