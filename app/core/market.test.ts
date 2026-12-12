import { describe, expect, it } from 'vitest'
import { cleanText, usd, amount, shortAddress, percent } from './format'
import { parseProxyMarket, parseTokensMulti, safeImageUrl } from './market'

const PY = '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo'

describe('CoinGecko on-chain data parsing', () => {
  it('reads tokens/multi', () => {
    const m = parseTokensMulti({
      data: [
        {
          attributes: {
            address: PY,
            name: 'PayPal USD',
            symbol: 'PYUSD',
            price_usd: '0.9996',
            image_url: 'https://coin-images.coingecko.com/coins/images/31212/large/PYUSD.png',
          },
        },
      ],
    })
    expect(m.get(PY)).toEqual({
      symbol: 'PYUSD',
      name: 'PayPal USD',
      priceUsd: 0.9996,
      imageUrl: 'https://coin-images.coingecko.com/coins/images/31212/large/PYUSD.png',
      liquidityUsd: null,
      volume24hUsd: null,
    })
  })
  it('drops bad addresses, prices and image hosts; strips bidi/control characters', () => {
    const m = parseTokensMulti({
      data: [
        { attributes: { address: 'nope', price_usd: '1' } },
        {
          attributes: {
            address: PY,
            name: 'Evil\u202eDSU',
            symbol: 'X\u0000Y',
            price_usd: 'NaN',
            image_url: 'http://evil.example/x.png',
          },
        },
      ],
    })
    expect(m.size).toBe(1)
    expect(m.get(PY)).toEqual({
      symbol: 'XY',
      name: 'EvilDSU',
      priceUsd: null,
      imageUrl: null,
      liquidityUsd: null,
      volume24hUsd: null,
    })
    expect(safeImageUrl('javascript:alert(1)')).toBeNull()
    expect(parseTokensMulti('garbage').size).toBe(0)
  })
  it('reads the proxy format', () => {
    expect(
      parseProxyMarket({ tokens: { [PY]: { symbol: 'PYUSD', name: 'PayPal USD', priceUsd: 1 } } }).get(PY)!.priceUsd,
    ).toBe(1)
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

describe('CoinGecko liquidity and volume', () => {
  it('reads total_reserve_in_usd (very long decimal strings) and 24h volume', () => {
    const long =
      '15123507.7085331157453450638612136367594032180377674934966887999145196767883707704142901821226420219486888706275'
    const m = parseTokensMulti({
      data: [
        {
          attributes: {
            address: PY,
            symbol: 'PYUSD',
            price_usd: '1',
            total_reserve_in_usd: long,
            volume_usd: { h24: '7090217.85' },
          },
        },
      ],
    })
    expect(m.get(PY)!.liquidityUsd).toBeCloseTo(15123507.7, 0)
    expect(m.get(PY)!.volume24hUsd).toBeCloseTo(7090217.85, 1)
  })
  it('rejects negative, absurd or non-numeric liquidity', () => {
    for (const bad of ['-5', 'abc', '1e20', null, {}]) {
      const m = parseTokensMulti({
        data: [{ attributes: { address: PY, total_reserve_in_usd: bad, volume_usd: bad } }],
      })
      expect(m.get(PY)!.liquidityUsd).toBeNull()
      expect(m.get(PY)!.volume24hUsd).toBeNull()
    }
  })
  it('passes liquidity through the proxy format', () => {
    expect(
      parseProxyMarket({ tokens: { [PY]: { symbol: 'P', priceUsd: 1, liquidityUsd: 5 } } }).get(PY)!.liquidityUsd,
    ).toBe(5)
  })
})
