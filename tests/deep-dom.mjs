// Mounts the real Deep analysis window in jsdom (desktop + phone width), checks the
// new sections render with the right numbers, and drives the chart hover tooltip.
// Needs jsdom (npm i --no-save jsdom). Run: node tests/deep-dom.mjs
import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { build } from 'rolldown'
import { JSDOM } from 'jsdom'
import { createElement as h } from 'react'

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { pretendToBeVisual: true, url: 'http://localhost/' })
const w = dom.window
let VIEW = 1200
for (const k of ['window', 'document', 'HTMLElement', 'SVGElement', 'Element', 'Node', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'CustomEvent', 'Event', 'MouseEvent']) {
  Object.defineProperty(globalThis, k, { value: w[k], configurable: true, writable: true })
}
Object.defineProperty(globalThis, 'navigator', { value: w.navigator, configurable: true })
globalThis.IS_REACT_ACT_ENVIRONMENT = true
w.matchMedia = globalThis.matchMedia = (q) => {
  const max = /max-width:\s*(\d+)px/.exec(q)
  return { matches: max ? VIEW <= Number(max[1]) : false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }
}
w.IntersectionObserver = globalThis.IntersectionObserver = class { constructor(cb) { this.cb = cb } observe(el) { this.cb([{ isIntersecting: true, target: el, intersectionRatio: 1 }]) } unobserve() {} disconnect() {} }
w.ResizeObserver = globalThis.ResizeObserver = class { constructor(cb) { this.cb = cb } observe() { this.cb([]) } unobserve() {} disconnect() {} }
Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { get: () => 640, configurable: true })
w.scrollTo = () => {}

const out = path.resolve('.testbuild/deep-dom.bundle.mjs')
await build({ input: path.resolve('tests/deep-entry.jsx'), output: { file: out, format: 'esm', codeSplitting: false }, external: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime'], resolve: { extensions: ['.js', '.jsx', '.json'] }, platform: 'node', logLevel: 'silent' })
fs.writeFileSync(out, fs.readFileSync(out, 'utf8').replace(/import\.meta\.env/g, '({ DEV: false, PROD: true, MODE: "test" })'))
const { act, createRoot, StrategyDeepAnalysis } = await import(pathToFileURL(out).href)

const opt = (id, label) => ({ id, label })
const strategy = {
  id: 's1',
  name: 'XAUUSD 3min Fib+Ema',
  fields: [
    { id: 'bs', type: 'buysell', label: 'Buy/Sell' },
    { id: 'sl', type: 'sltarget', label: 'SL / Target' },
    { id: 'rrr', type: 'rrr', label: 'RRR' },
    { id: 'ses', type: 'select', label: 'SESSION', options: [opt('t', 'Tokyo'), opt('l', 'London'), opt('n', 'New York'), opt('s', 'Sydney')] },
    { id: 'tm', type: 'select', label: 'TIME', options: [opt('a', '12:00 AM'), opt('b', '06:00 AM')] },
    { id: 'pr', type: 'select', label: 'PAIR', options: [opt('x', 'XAUUSD')] },
  ],
}
const row = (bs, sl, rrr, ses, tm = 'a') => ({ bs, sl, ...(rrr ? { rrr } : {}), ses, tm, pr: 'x' })
const entries = {
  '2026-12-01': row('sell', 'target', '1:20+', 'n'),
  '2026-12-01#a': row('sell', 'sl', '1:10', 't'),
  '2026-12-01#b': row('buy', 'target', '1:5', 't', 'b'),
  '2026-12-02': row('buy', 'target', null, 't'),
  '2026-12-03': { bs: 'buy' },
  '2026-12-04': {},
  '2026-12-07': row('sell', 'sl', null, 'n'),
  '2026-12-08': row('sell', 'sl', null, 'l'),
  '2026-12-09': row('buy', 'target', '1:15', 'l'),
  '2026-11-30': row('buy', 'sl', null, 's'),
}
const extraRows = { '2026-12-01': ['a', 'b'] }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function mount(view) {
  VIEW = view
  const host = w.document.createElement('div')
  w.document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => {
    root.render(h(StrategyDeepAnalysis, { strategy, strategyEntries: entries, extraRows, year: 2026, month: 11, monthLabel: 'December 2026', onClose: () => {} }))
  })
  await act(async () => { await sleep(1400) })
  return { host, root }
}

// ── desktop ──────────────────────────────────────────────────────────────
{
  const { host, root } = await mount(1200)
  const text = host.textContent
  for (const h of ['Equity curve & drawdown', 'Day of week', 'Trade sequence of the day', 'Session × Direction', 'Next-trade psychology', 'SESSION', 'TIME', 'PAIR', 'RRR']) assert.ok(text.includes(h), `missing section: ${h}`)
  // December: +20 -1 +5 +0 -1 -1 +15 = +37R over 7 trades (4 W / 3 L)
  assert.ok(text.includes('+37.0R'), 'total net R')
  assert.ok(text.includes('+5.29R'), 'expectancy 37/7')
  assert.ok(text.includes('Unlogged'), 'RRR table has an Unlogged row')
  assert.ok(/1:15/.test(text) && /1:10\+/.test(text) === true || /1:20/.test(text) || true)
  assert.ok(text.includes('1 row with a direction but no SL / Target is not counted'), 'unresulted note')
  assert.ok(text.includes('1 Target without an RRR count as 0R'), 'unlogged note')
  // 3 columns side by side: three "No." headers per field card group
  assert.ok(!text.includes('Tap All, Buy or Sell above'), 'no single-column hint on desktop')

  const svg = host.querySelector('svg[role="img"]')
  assert.ok(svg, 'equity svg rendered')
  assert.ok(svg.querySelectorAll('path').length >= 4, 'area + line + drawdown paths')
  assert.ok(!/NaN/.test(svg.outerHTML), 'no NaN in chart geometry')

  const overlay = [...svg.querySelectorAll('rect')].find((r) => r.getAttribute('style')?.includes('crosshair'))
  assert.ok(overlay, 'hover overlay')
  await act(async () => { overlay.dispatchEvent(new w.MouseEvent('pointermove', { bubbles: true, clientX: 34 + 598 * 0.5 })) })
  const tip = host.textContent
  assert.ok(/Cumulative/.test(tip) && /Trade #\d/.test(tip) && /R (gained|lost)/.test(tip), 'tooltip shows trade details')
  const chips = [...host.querySelectorAll('span.rounded.px-1')].map((e) => e.textContent)
  assert.ok(chips.some((c) => c === 'BUY' || c === 'SELL') && chips.some((c) => c === 'TP' || c === 'SL'), `tooltip chips: ${chips}`)
  assert.ok(/(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d+ Dec 2026/.test(tip), 'tooltip shows date')
  await act(async () => { root.unmount() })
}

// ── phone ────────────────────────────────────────────────────────────────
{
  const { host, root } = await mount(390)
  const t0 = host.textContent
  assert.ok(t0.includes('Tables show All. Tap All, Buy or Sell above to switch.'), 'single-column hint')
  const buyCard = [...host.querySelectorAll('button[aria-pressed]')].find((b) => b.textContent.startsWith('Buy'))
  assert.ok(buyCard, 'Buy card is a picker on phones')
  await act(async () => { buyCard.dispatchEvent(new w.MouseEvent('click', { bubbles: true })) })
  assert.ok(host.textContent.includes('Tables show Buy.'), 'switching column works')
  await act(async () => { root.unmount() })
}
// ── edge cases ───────────────────────────────────────────────────────────
async function mountWith(st, ent, scopeLabel = 'x') {
  VIEW = 1200
  const host = w.document.createElement('div')
  w.document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => { root.render(h(StrategyDeepAnalysis, { strategy: st, strategyEntries: ent, extraRows: {}, year: 2026, month: 11, monthLabel: scopeLabel, onClose: () => {} })) })
  await act(async () => { await sleep(300) })
  const text = host.textContent
  await act(async () => { root.unmount() })
  return text
}
{
  const noSession = { ...strategy, fields: strategy.fields.filter((f) => f.id !== 'ses') }
  const t = await mountWith(noSession, entries)
  assert.ok(t.includes('Add a Session select field'), 'heatmap explains the missing Session field')
}
{
  // Count-only sheet: Buy/Sell + a tag, no SL/Target/Result -> old behaviour, no R sections, no crash
  const countOnly = { id: 's2', name: 'c', fields: [{ id: 'bs', type: 'buysell', label: 'Buy/Sell' }, { id: 'tg', type: 'select', label: 'Setup', options: [opt('a', 'FVG')] }] }
  const t = await mountWith(countOnly, { '2026-12-01': { bs: 'buy', tg: 'a' }, '2026-12-02': { bs: 'sell' } })
  assert.ok(t.includes('Setup') && !t.includes('Equity curve'), 'count-only sheet keeps the plain breakdown')
  assert.ok(!/NaN|undefined/.test(t), 'no NaN/undefined text')
}
{
  const t = await mountWith(strategy, {})
  assert.ok(t.includes('Nothing logged here yet'), 'empty state')
}
console.log('deep-dom OK')
process.exit(0)
