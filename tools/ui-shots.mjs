// Before/after UI screenshots of the 4 key screens at phone sizes and Android font scales.
// Renders the app's React Native screens through react-native-web in headless Chrome (dev harness only).
// Usage: node ui-shots.mjs <outDir> <harness.json> [--sizes 360x780,412x915] [--scales 1,1.3]
// Needs: a web export served at BASE_RO (mainnet build) and BASE_LOCAL (localnet build), a local validator for the localnet screens.
import puppeteer from 'puppeteer-core'
import { readFileSync, mkdirSync } from 'node:fs'
const [out, harnessFile, ...rest] = process.argv.slice(2)
const arg = (k, d) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : d }
const sizes = arg('--sizes', '360x780,412x915').split(',').map((s) => s.split('x').map(Number))
const scales = arg('--scales', '1,1.3').split(',').map(Number)
const BASE_RO = process.env.BASE_RO || 'http://127.0.0.1:8099'
const BASE_LOCAL = process.env.BASE_LOCAL || 'http://127.0.0.1:8098'
const EXAMPLE = '9x6ZXkYmrzs36pXPUEtWQfSyvvywLNcgFFGoBySz8g3j'
const harness = JSON.parse(readFileSync(harnessFile, 'utf8'))
mkdirSync(out, { recursive: true })
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, GET, OPTIONS' }

async function open(w, h, scale, h2, cluster) {
  const page = await browser.newPage()
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true })
  // Simulated S23-style insets: 40dp status bar with a centred punch-hole camera, 24dp gesture bar.
  await page.evaluateOnNewDocument((hh, s, c) => {
    window.__HANDS_OFF_HARNESS__ = { ...(hh || {}), fontScale: s, insets: { top: 40, bottom: 24, left: 0, right: 0 }, deviceChrome: true }
    localStorage.setItem('hands-off.settings.v1', JSON.stringify({ cluster: c, customRpc: null }))
  }, h2, scale, cluster)
  await page.setRequestInterception(true)
  page.on('request', async (req) => {
    const u = req.url()
    if (!u.startsWith('https://api.mainnet-beta.solana.com')) return req.continue()
    if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers: CORS })
    try {
      const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: req.postData() })
      req.respond({ status: r.status, headers: { ...CORS, 'content-type': 'application/json' }, body: await r.text() })
    } catch { req.abort() }
  })
  page.on('pageerror', (e) => console.log('pageerror:', String(e).slice(0, 200)))
  return page
}
async function overflow(page) {
  return page.evaluate(() => {
    const iw = window.innerWidth
    const bad = [...document.querySelectorAll('div,span,img,input')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > iw + 1 })
    // Text clipped by its own box (numberOfLines truncation is allowed and shows an ellipsis).
    const clipped = [...document.querySelectorAll('div[dir="auto"],span')].filter((e) => e.scrollHeight > e.clientHeight + 2 && getComputedStyle(e).overflow === 'hidden' && !getComputedStyle(e).webkitLineClamp?.match(/\d/)).length
    return { overflowX: document.documentElement.scrollWidth > iw, offRight: bad.length, clipped, ...(bad.length ? { first: (bad[0].innerText || bad[0].tagName).slice(0, 40) } : {}) }
  })
}
const report = []
for (const [w, h] of sizes) for (const s of scales) {
  const tag = `${w}x${h}@${s}`
  // 1. Onboarding
  let p = await open(w, h, s, null, 'mainnet')
  await p.goto(`${BASE_RO}/`, { waitUntil: 'networkidle2' })
  await p.waitForFunction(() => document.body.innerText.includes('Who else can touch'), { timeout: 60000 })
  await sleep(700); await p.screenshot({ path: `${out}/1-onboarding-${tag}.png` }); report.push(['onboarding', tag, await overflow(p)])
  await p.close()
  // 2. Headline (read-only mainnet example)
  p = await open(w, h, s, null, 'mainnet')
  await p.goto(`${BASE_RO}/wallet/${EXAMPLE}?ro=1`, { waitUntil: 'networkidle2' })
  await p.waitForSelector('[data-testid="headline"]', { timeout: 90000 })
  await sleep(2500); await p.screenshot({ path: `${out}/2-headline-${tag}.png` }); report.push(['headline', tag, await overflow(p)])
  await p.close()
  // 3. Approvals (own localnet wallet) with two selected
  p = await open(w, h, s, harness, 'localnet')
  await p.goto(`${BASE_LOCAL}/wallet/${harness.address}?tab=approvals`, { waitUntil: 'networkidle2' })
  await p.waitForSelector('[data-testid="headline"]', { timeout: 90000 })
  await sleep(1200)
  for (const b of (await p.$$('[role="checkbox"]')).slice(0, 2)) { await b.click(); await sleep(250) }
  await p.evaluate(() => document.querySelector('[role="checkbox"]')?.scrollIntoView({ block: 'center' }))
  await sleep(600); await p.screenshot({ path: `${out}/3-approvals-${tag}.png` }); report.push(['approvals', tag, await overflow(p)])
  // 4. Review / sign
  await p.click('[data-testid="revoke-selected"]')
  await p.waitForFunction(() => /Simulation/.test(document.body.innerText), { timeout: 60000 })
  await sleep(900); await p.screenshot({ path: `${out}/4-review-${tag}.png` }); report.push(['review', tag, await overflow(p)])
  await p.close()
  console.log('done', tag)
}
for (const r of report) console.log(r[0].padEnd(10), r[1].padEnd(12), JSON.stringify(r[2]))
await browser.close()
