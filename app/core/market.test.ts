import { describe, expect, it } from 'vitest'
import { cleanText, usd, amount, shortAddress, percent } from './format'
import { parseProxyMarket, parseTokensMulti, safeImageUrl } from './market'

const PY = '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo'

describe('CoinGecko on-chain data parsing', () => {
  it('reads tokens/multi', () => {
    const m = parseTokensMulti({
      data: [{ attributes: { address: PY, name: 'PayPal USD', symbol: 'PYUSD', price_usd: '0.9996', image_url: 'https://coin-images.coingecko.com/coins/images/31212/large/PYUSD.png' } }],
    })
    expect(m.get(PY)).toEqual({ symbol: 'PYUSD', name: 'PayPal USD', priceUsd: 0.9996, imageUrl: 'https://coin-images.coingecko.com/coins/images/31212/large/PYUSD.png' })
  })
  it('drops bad addresses, prices and image hosts; strips bidi/control characters', () => {
    const m = parseTokensMulti({
      data: [
        { attributes: { address: 'nope', price_usd: '1' } },
        { attributes: { address: PY, name: 'Evil\u202eDSU', symbol: 'X\u0000Y', price_usd: 'NaN', image_url: 'http://evil.example/x.png' } },
      ],
    })
    expect(m.size).toBe(1)
    expect(m.get(PY)).toEqual({ symbol: 'XY', name: 'EvilDSU', priceUsd: null, imageUrl: null })
    expect(safeImageUrl('javascript:alert(1)')).toBeNull()
    expect(parseTokensMulti('garbage').size).toBe(0)
  })
  it('reads the proxy format', () => {
    expect(parseProxyMarket({ tokens: { [PY]: { symbol: 'PYUSD', name: 'PayPal USD', priceUsd: 1 } } }).get(PY)!.priceUsd).toBe(1)
  })
})

describe('formatting', () => {
  it('formats dollars', () => {
    expect(usd(1234.5)).toBe('$1,234.50')
    expect(usd(0.004)).toBe('<$0.01')
    expect(usd(null)).toBe('—')
    expect(usd(5403855.27, { compact: true })).toBe('$5.4M')
  })
  it('formats amounts, addresses and percents', () => {
    expect(amount('5406880.406')).toBe('5,406,880.406')
    expect(shortAddress('2apBGMsS6ti9RyF5TwQTDswXBWskiJP2LD4cUEDqYJjk')).toBe('2apB…YJjk')
    expect(percent(1, 3)).toBe('33%')
    expect(percent(1, 1000)).toBe('<1%')
    expect(cleanText('a'.repeat(100), 5)).toBe('aaaaa')
  })
})
