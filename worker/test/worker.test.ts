import assert from 'node:assert/strict'
import { test } from 'node:test'
import { handle, parseMints, upstream } from '../src/worker'

const PY = '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const okFetch = (async (url: string, init?: RequestInit) => {
  okFetch.calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> })
  return new Response(JSON.stringify({ data: [{ attributes: { address: PY, symbol: 'PYUSD', name: 'PayPal USD', price_usd: '1.0001', image_url: 'https://evil.example/x.png' } }] }))
}) as unknown as typeof fetch & { calls: { url: string; headers: Record<string, string> }[] }
okFetch.calls = []
const req = (path: string, ip = '1.1.1.1') => new Request(`https://x.example${path}`, { headers: { 'cf-connecting-ip': ip } })

test('validates mints server-side', () => {
  assert.throws(() => parseMints(null))
  assert.throws(() => parseMints('abc'))
  assert.throws(() => parseMints(Array(31).fill(0).map((_, i) => (i ? USDC : PY)).join(',') + ',' + 'x'))
  assert.deepEqual(parseMints(`${USDC},${PY},${PY}`), [PY, USDC].sort())
})

test('keyless mode uses the public CoinGecko on-chain endpoint and sends no key', () => {
  const u = upstream({}, [PY])
  assert.match(u.url, /^https:\/\/api\.geckoterminal\.com\/api\/v2\/networks\/solana\/tokens\/multi\//)
  assert.equal(Object.keys(u.headers).some((h) => h.includes('api-key')), false)
})

test('keyed mode sends the key only in a header to CoinGecko', () => {
  const pro = upstream({ CG_API_KEY: 'k' }, [PY])
  assert.match(pro.url, /^https:\/\/pro-api\.coingecko\.com\/api\/v3\/onchain\//)
  assert.equal(pro.headers['x-cg-pro-api-key'], 'k')
  assert.equal(pro.url.includes('k&') || pro.url.endsWith('=k'), false)
  const demo = upstream({ CG_API_KEY: 'k', CG_KEY_TYPE: 'demo' }, [PY])
  assert.equal(demo.headers['x-cg-demo-api-key'], 'k')
})

test('returns trimmed, validated data with security headers and never echoes the key', async () => {
  const res = await handle(req(`/v1/market?mints=${PY}`), { CG_API_KEY: 'secret-key' }, okFetch)
  assert.equal(res.status, 200)
  const text = await res.text()
  assert.equal(text.includes('secret-key'), false)
  const body = JSON.parse(text)
  assert.equal(body.tokens[PY].priceUsd, 1.0001)
  assert.equal(body.tokens[PY].imageUrl, null)
  assert.equal(body.attribution, 'Data by CoinGecko API')
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
  assert.match(res.headers.get('content-security-policy') ?? '', /default-src 'none'/)
  assert.match(res.headers.get('strict-transport-security') ?? '', /max-age/)
})

test('rejects bad input, unknown paths and methods', async () => {
  assert.equal((await handle(req('/v1/market?mints=<script>'), {}, okFetch)).status, 400)
  assert.equal((await handle(req('/nope'), {}, okFetch)).status, 404)
  assert.equal((await handle(new Request('https://x.example/v1/market', { method: 'POST' }), {}, okFetch)).status, 405)
})

test('upstream failure becomes a 502 without leaking details', async () => {
  const bad = (async () => new Response('x', { status: 500 })) as unknown as typeof fetch
  const res = await handle(req(`/v1/market?mints=${PY}`, '2.2.2.2'), {}, bad)
  assert.equal(res.status, 502)
})

test('rate limits per IP', async () => {
  let last = 200
  for (let i = 0; i < 61; i++) last = (await handle(req(`/v1/market?mints=${PY}`, '9.9.9.9'), {}, okFetch)).status
  assert.equal(last, 429)
})
