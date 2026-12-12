// Phone-size screenshots of the real app screens, rendered from the app's own React Native code via
// react-native-web in headless Chrome. Dev harness only. Usage: node shots.mjs <scenario> <outDir> [harness.json]
import puppeteer from 'puppeteer-core'
import { readFileSync, mkdirSync } from 'node:fs'
const [scenario, out, harnessFile] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const BASE = process.env.BASE || 'http://127.0.0.1:8099'
const W = 412, H = 915, DPR = 2.5
const EXAMPLE = '9x6ZXkYmrzs36pXPUEtWQfSyvvywLNcgFFGoBySz8g3j'
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: true })
const page = await browser.newPage()
await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, isMobile: true, hasTouch: true })
const harness = harnessFile ? JSON.parse(readFileSync(harnessFile, 'utf8')) : null
const settings = { cluster: harness?.cluster ?? 'mainnet', customRpc: null }
await page.evaluateOnNewDocument((h, s) => {
  if (h) window.__HANDS_OFF_HARNESS__ = h
  localStorage.setItem('hands-off.settings.v1', JSON.stringify(s))
}, harness, settings)
// Browsers add an Origin header that api.mainnet-beta.solana.com answers with 403; the Android app's
// native fetch sends no Origin. For the web harness only, relay those RPC calls from Node (no Origin).
await page.setRequestInterception(true)
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, GET, OPTIONS' }
page.on('request', async (req) => {
  const u = req.url()
  if (!u.startsWith('https://api.mainnet-beta.solana.com')) return req.continue()
  if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers: CORS })
  try {
    const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: req.postData() })
    req.respond({ status: r.status, headers: { ...CORS, 'content-type': 'application/json' }, body: await r.text() })
  } catch { req.abort() }
})
page.on('console', (m) => { if (m.type() === 'error') console.log('console.error:', m.text().slice(0, 200)) })
page.on('pageerror', (e) => console.log('pageerror:', String(e).slice(0, 300)))

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function waitText(t, timeout = 60000) {
  await page.waitForFunction((t) => document.body.innerText.includes(t), { timeout, polling: 300 }, t)
}
async function clickText(t, role) {
  const ok = await page.evaluate((t, role) => {
    const els = [...document.querySelectorAll(role ? `[role="${role}"]` : '[role="button"],[role="tab"],[role="link"],[role="checkbox"],div,span')]
    const el = els.reverse().find((e) => e.innerText && e.innerText.trim().startsWith(t))
    if (!el) return false
    el.click()
    return true
  }, t, role)
  if (!ok) throw new Error('not found: ' + t)
  await sleep(500)
}
async function scrollTo(t) {
  await page.evaluate((t) => {
    const el = [...document.querySelectorAll('div,span')].reverse().find((e) => e.innerText && e.innerText.trim().startsWith(t))
    el?.scrollIntoView({ block: 'start' })
  }, t)
  await sleep(400)
}
async function shot(name) {
  await sleep(600)
  await page.screenshot({ path: `${out}/${name}.png` })
  console.log('shot', name)
}
async function overflow(label) {
  const res = {}
  for (const w of [360, 390, 414, 430]) {
    await page.setViewport({ width: w, height: H, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
    await sleep(500)
    res[w] = await page.evaluate(() => {
      const iw = window.innerWidth
      const bad = [...document.querySelectorAll('div,span,img')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > iw + 1 }).length
      return { scrollWidth: document.documentElement.scrollWidth, innerWidth: iw, overflowing: bad }
    })
  }
  await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, isMobile: true, hasTouch: true })
  console.log('overflow', label, JSON.stringify(res))
}

if (scenario === 'readonly') {
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle2' })
  await waitText('Who else can touch')
  await shot('01-onboarding-connect')
  await overflow('onboarding')
  await page.type('input[aria-label="Solana address"]', EXAMPLE)
  await scrollTo('Check any address')
  await shot('06-read-only-mode')
  await page.goto(`${BASE}/wallet/${EXAMPLE}?ro=1`, { waitUntil: 'networkidle2' })
  await page.waitForSelector('[data-testid="headline"]', { timeout: 90000 })
  await sleep(2500)
  await shot('02-exposure-headline')
  await overflow('wallet')
  await scrollTo('What token issuers can do')
  await clickText('USDG')
  await scrollTo('Issuers')
  await shot('03-issuer-powers')
  await clickText('Keys', 'tab')
  await scrollTo('Issuers')
  await shot('04-key-map')
  await clickText('Approvals', 'tab')
  await scrollTo('Issuers')
  await shot('04b-read-only-approvals')
} else if (scenario === 'own') {
  const addr = harness.address
  await page.goto(`${BASE}/wallet/${addr}?tab=approvals`, { waitUntil: 'networkidle2' })
  await page.waitForSelector('[data-testid="headline"]', { timeout: 90000 })
  await sleep(1500)
  await shot('07-own-wallet-headline')
  await scrollTo('Issuers')
  const boxes = await page.$$('[role="checkbox"]')
  for (const b of boxes.slice(0, 2)) { await b.click(); await sleep(300) }
  await shot('05-approvals-revoke')
  await overflow('approvals')
  await page.click('[data-testid="revoke-selected"]')
  await waitText('Checks done on this phone')
  await page.waitForFunction(() => document.body.innerText.includes('Simulation:') || document.body.innerText.includes('Refused') || document.body.innerText.includes('already gone'), { timeout: 60000 })
  await sleep(800)
  await shot('08-review-before-sign')
  await clickText('Exactly what you will sign')
  await scrollTo('Checks done on this phone')
  await shot('09-review-exact-transaction')
  if (process.env.SIGN === '1') {
    await page.click('[data-testid="sign"]')
    await page.waitForFunction(() => document.body.innerText.includes('Approvals removed.') || document.body.innerText.includes('failed'), { timeout: 90000 })
    await sleep(800)
    await shot('10-signed-done')
    await clickText('Back to wallet')
    await page.waitForSelector('[data-testid="headline"]', { timeout: 60000 })
    await sleep(2500)
    await scrollTo('Issuers')
    await shot('11-after-revoke')
  }
}
else if (scenario === 'demo') {
  const addr = harness.address
  await page.goto(`${BASE}/wallet/${addr}?tab=approvals`, { waitUntil: 'networkidle2' })
  await page.waitForSelector('[data-testid="headline"]', { timeout: 90000 })
  await page.click('[data-testid="demo-approval"]')
  await waitText('Checks done on this phone')
  await page.waitForFunction(() => /Simulation (passed|failed)/.test(document.body.innerText), { timeout: 60000 })
  await sleep(600)
  await shot('12-demo-approval-review')
  await page.click('[data-testid="sign"]')
  await page.waitForFunction(() => /Test approval created\.|Not confirmed|failed|did not finish/i.test(document.body.innerText), { timeout: 90000 })
  await sleep(800)
  await shot('13-demo-approval-done')
  console.log((await page.evaluate(() => document.body.innerText)).slice(0, 400))
}
await browser.close()
