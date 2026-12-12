// 0.2.0 screenshots of the new screens through react-native-web (dev harness only).
// Usage: node shots-020.mjs <outDir>   (web export served at BASE, default http://127.0.0.1:8097)
// Store screenshots (1080x1920): SIZES=360x640 DSF=3 node shots-020.mjs <outDir>
import puppeteer from 'puppeteer-core'
import { mkdirSync } from 'node:fs'
const out = process.argv[2]
const BASE = process.env.BASE || 'http://127.0.0.1:8097'
const EXAMPLE = '9x6ZXkYmrzs36pXPUEtWQfSyvvywLNcgFFGoBySz8g3j'
const DEVNET = process.env.DEVNET_WALLET || '2UfuhzXzo5hihg1ky222M4yrrsGpbLBGGVVUMwL4vjGm'
const sizes = (process.env.SIZES || '360x780,412x915').split(',').map((s) => s.split('x').map(Number))
mkdirSync(out, { recursive: true })
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, GET, OPTIONS' }
async function open(w, h, cluster, extra = {}) {
  const page = await browser.newPage()
  await page.setViewport({ width: w, height: h, deviceScaleFactor: Number(process.env.DSF || 2.625), isMobile: true, hasTouch: true })
  await page.evaluateOnNewDocument((c, x) => {
    window.__HANDS_OFF_HARNESS__ = { fontScale: 1, insets: { top: 40, bottom: 24, left: 0, right: 0 }, deviceChrome: true }
    localStorage.setItem('hands-off.settings.v1', JSON.stringify({ cluster: c, customRpc: null }))
    for (const [k, v] of Object.entries(x)) localStorage.setItem(k, v)
  }, cluster, extra)
  await page.setRequestInterception(true)
  page.on('request', async (req) => {
    const u = req.url()
    if (!/^https:\/\/api\.(mainnet-beta|devnet)\.solana\.com/.test(u)) return req.continue()
    if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers: CORS })
    try {
      const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: req.postData() })
      req.respond({ status: r.status, headers: { ...CORS, 'content-type': 'application/json' }, body: await r.text() })
    } catch { req.abort() }
  })
  page.on('pageerror', (e) => console.log('pageerror:', String(e).slice(0, 200)))
  return page
}
async function check(page) {
  return page.evaluate(() => {
    const iw = window.innerWidth
    const bad = [...document.querySelectorAll('div,span,img,input')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > iw + 1 })
    const ell = [...document.querySelectorAll('div[dir="auto"]')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis').map((e) => e.innerText.slice(0, 30))
    return { overflowX: document.documentElement.scrollWidth > iw, offRight: bad.length, truncated: ell.slice(0, 4) }
  })
}
async function scrollTo(page, text, back = 0) {
  await page.evaluate((t, b) => {
    const el = [...document.querySelectorAll('div[dir="auto"]')].find((e) => e.innerText.trim().startsWith(t))
    el?.scrollIntoView({ block: 'start' })
    let p = el?.parentElement
    while (p && !(p.scrollHeight > p.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement
    if (p && b) p.scrollTop -= b
  }, text, back)
  await sleep(500)
}
async function clickText(page, text) {
  await page.evaluate((t) => {
    const el = [...document.querySelectorAll('[role="button"],[role="tab"]')].find((e) => e.innerText.trim().startsWith(t))
    el?.click()
  }, text)
  await sleep(700)
}
const report = []
const shot = async (p, name, tag) => { await p.screenshot({ path: out + '/' + name + '-' + tag + '.png' }); report.push([name, tag, await check(p)]) }
for (const [w, h] of sizes) {
  const tag = w + 'x' + h
  let p = await open(w, h, 'mainnet')
  await p.goto(BASE + '/', { waitUntil: 'networkidle2' })
  await p.waitForFunction(() => document.body.innerText.includes('Try the signing flow'), { timeout: 60000 })
  await scrollTo(p, 'Try the signing flow'); await shot(p, '01-onboarding-guide', tag); await p.close()

  p = await open(w, h, 'mainnet')
  await p.goto(BASE + '/wallet/' + EXAMPLE + '?ro=1', { waitUntil: 'networkidle2' })
  await p.waitForSelector('[data-testid="split-headline"]', { timeout: 90000 })
  await sleep(2500); await shot(p, '02-split-headline', tag)
  await scrollTo(p, 'Needs a look'); await sleep(300)
  await p.evaluate(() => window.scrollBy?.(0, 0))
  await scrollTo(p, 'By design'); await shot(p, '03-issuers-by-design', tag)
  await clickText(p, 'PYUSD'); await scrollTo(p, 'Could you get out', 300); await shot(p, '04-token-exit', tag)
  await clickText(p, 'Cross-check with CoinGecko'); await sleep(6000); await scrollTo(p, 'Could you get out', 40); await shot(p, '04b-crosscheck', tag)
  await p.click('[data-testid="share"]'); await sleep(2000); await shot(p, '05-share-card', tag)
  await p.close()

  p = await open(w, h, 'devnet')
  await p.goto(BASE + '/try', { waitUntil: 'networkidle2' })
  await sleep(2500); await shot(p, '06-try-walkthrough', tag); await p.close()

  p = await open(w, h, 'devnet')
  await p.goto(BASE + '/wallet/' + DEVNET + '?ro=1', { waitUntil: 'networkidle2' })
  await p.waitForSelector('[data-testid="split-headline"]', { timeout: 90000 })
  await sleep(2000); await shot(p, '07-devnet-not-real-money', tag); await p.close()

  p = await open(w, h, 'mainnet', { 'hands-off.watch.v1': JSON.stringify({ enabled: true, wallets: [{ address: EXAMPLE, cluster: 'mainnet' }], lastRun: Date.now() - 1800000 }) })
  await p.goto(BASE + '/settings', { waitUntil: 'networkidle2' })
  await sleep(1500); await scrollTo(p, 'Alerts on this phone'); await shot(p, '08-settings-alerts', tag); await p.close()
  console.log('done', tag)
}
for (const r of report) console.log(r[0].padEnd(28), r[1].padEnd(9), JSON.stringify(r[2]))
await browser.close()
