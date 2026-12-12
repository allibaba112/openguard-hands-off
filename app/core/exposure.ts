// Dollar exposure: who else can touch what you hold, and what it is worth. Pure function, fully tested.
import { shortAddress } from './format'
import { KNOWN_TOKENS, WSOL_MINT } from './known'
import { POWER_INFO, type MintFacts, type PowerKind } from './powers'
import { toUi, toUiString, type Holding } from './holdings'
import type { Market } from './market'
import { exitOf, type ExitKind } from './exit'

/** Powers that let someone stop or take your tokens. These make a holding's full value "touchable". */
export const TOUCH_POWERS: readonly PowerKind[] = ['seize', 'freeze', 'pause', 'default-state']

export type ControlKind = PowerKind | 'approval'

export interface Control {
  kind: ControlKind
  key: string
  label: string
  /** Plain-language explanation. */
  what: string
  /** Only approvals can be removed by the holder. */
  revocable: boolean
  /** True if this control can stop, take or spend the holder's tokens (vs. supply/metadata controls). */
  touches: boolean
  /** USD this control can touch in this holding. */
  usd: number | null
}

export interface HoldingView {
  holding: Holding
  symbol: string
  name: string
  imageUrl: string | null
  issuer: string | null
  uiAmount: string
  priceUsd: number | null
  valueUsd: number | null
  /** USD that someone other than you can freeze, take, pause or spend. */
  touchableUsd: number | null
  controls: Control[]
  seekerGenesis: boolean
  nonTransferable: boolean
  /** CoinGecko on-chain pool liquidity and 24h volume for this token (null if unknown). */
  liquidityUsd: number | null
  volume24hUsd: number | null
  /** Could the holder sell this on Solana DEXs? From liquidity vs. holding size. */
  exit: { kind: ExitKind; share: number | null }
  /** Approval details, if any. */
  approval: { delegate: string; uiAllowance: string; atRiskUsd: number | null; unlimited: boolean } | null
}

export interface KeyView {
  key: string
  label: string | null
  kinds: ControlKind[]
  /** Holdings (by token account) this key can touch. */
  accounts: string[]
  symbols: string[]
  usd: number
  revocable: boolean
}

export interface Exposure {
  owner: string
  totalUsd: number
  touchableUsd: number
  byPower: { seize: number; freeze: number; pause: number; approval: number }
  holdings: HoldingView[]
  approvals: HoldingView[]
  keys: KeyView[]
  unpricedCount: number
  solUsd: number | null
  sol: string
}

const U64_MAX = 18446744073709551615n

/** Raw-amount × price without losing precision on big integer parts. */
export function valueOf(rawAmount: bigint, decimals: number, price: number | null): number | null {
  if (price === null) return null
  return toUi(rawAmount, decimals) * price
}

export function buildExposure(input: {
  owner: string
  holdings: Holding[]
  mints: Map<string, MintFacts | null>
  market: Market
  lamports: bigint
}): Exposure {
  const { owner, holdings, mints, market } = input
  const solPrice = market.get(WSOL_MINT)?.priceUsd ?? null
  const solUsd = solPrice === null ? null : toUi(input.lamports, 9) * solPrice
  const views: HoldingView[] = []
  const keyMap = new Map<string, KeyView>()
  const byPower = { seize: 0, freeze: 0, pause: 0, approval: 0 }
  let unpricedCount = 0
  // Label keys with the issuer when the key holds a power over a well-known mint.
  const keyLabels = new Map<string, string>()
  for (const h of holdings) {
    const known = KNOWN_TOKENS[h.mint]
    const f = mints.get(h.mint)
    if (known && f) for (const p of f.powers) if (p.key && !keyLabels.has(p.key)) keyLabels.set(p.key, known.issuer)
  }

  for (const h of holdings) {
    const show = h.amountRaw > 0n || h.delegate !== null
    if (!show) continue
    const f = mints.get(h.mint) ?? null
    const m = market.get(h.mint)
    const known = KNOWN_TOKENS[h.mint]
    const price = m?.priceUsd ?? null
    const valueUsd = valueOf(h.amountRaw, h.decimals, price)
    if (h.amountRaw > 0n && valueUsd === null) unpricedCount++
    const controls: Control[] = []
    let full = false
    const cats = new Set<'seize' | 'freeze' | 'pause'>()
    for (const p of f?.powers ?? []) {
      if (!p.key && p.kind !== 'default-state' && p.kind !== 'pause') continue
      const touches = TOUCH_POWERS.includes(p.kind) && !(p.kind === 'default-state' && p.setting !== 'state=frozen')
      if (touches) full = true
      controls.push({
        kind: p.kind,
        key: p.key ?? 'none',
        label: POWER_INFO[p.kind].label,
        what: POWER_INFO[p.kind].what,
        revocable: false,
        touches,
        usd: touches ? valueUsd : null,
      })
      if (touches) cats.add(p.kind === 'seize' ? 'seize' : p.kind === 'pause' ? 'pause' : 'freeze')
    }
    if (valueUsd !== null) for (const c of cats) byPower[c] += valueUsd
    let approval: HoldingView['approval'] = null
    let approvalUsd: number | null = null
    if (h.delegate) {
      const allowed = h.delegatedRaw < h.amountRaw ? h.delegatedRaw : h.amountRaw
      approvalUsd = valueOf(allowed, h.decimals, price)
      approval = {
        delegate: h.delegate,
        uiAllowance: toUiString(h.delegatedRaw, h.decimals),
        atRiskUsd: approvalUsd,
        unlimited: h.delegatedRaw === U64_MAX,
      }
      controls.unshift({
        kind: 'approval',
        key: h.delegate,
        label: 'Spending approval',
        what: 'You approved this address to move tokens out of this account without asking you again. You can revoke it.',
        revocable: true,
        touches: true,
        usd: approvalUsd,
      })
      if (approvalUsd !== null) byPower.approval += approvalUsd
    }
    const touchableUsd = valueUsd === null ? null : full ? valueUsd : (approvalUsd ?? 0)
    const view: HoldingView = {
      holding: h,
      // Wrapped SOL is priced like SOL (same CoinGecko price as the SOL balance) but labelled wSOL so the two are not confused.
      symbol: h.mint === WSOL_MINT ? 'wSOL' : (m?.symbol ?? known?.symbol ?? shortAddress(h.mint, 3)),
      name: m?.name ?? (known ? known.symbol : 'Unknown token'),
      imageUrl: m?.imageUrl ?? null,
      issuer: known?.issuer ?? f?.powers.map((p) => (p.key ? keyLabels.get(p.key) : undefined)).find(Boolean) ?? null,
      uiAmount: toUiString(h.amountRaw, h.decimals),
      priceUsd: price,
      valueUsd,
      touchableUsd,
      controls,
      seekerGenesis: f?.seekerGenesis ?? false,
      nonTransferable: f?.nonTransferable ?? false,
      liquidityUsd: m?.liquidityUsd ?? null,
      volume24hUsd: m?.volume24hUsd ?? null,
      exit: exitOf(valueUsd, m?.liquidityUsd),
      approval,
    }
    views.push(view)
    for (const c of controls) {
      if (c.key === 'none' || !c.touches) continue
      let k = keyMap.get(c.key)
      if (!k) {
        k = {
          key: c.key,
          label: c.kind === 'approval' ? null : (keyLabels.get(c.key) ?? null),
          kinds: [],
          accounts: [],
          symbols: [],
          usd: 0,
          revocable: false,
        }
        keyMap.set(c.key, k)
      }
      if (!k.kinds.includes(c.kind)) k.kinds.push(c.kind)
      if (!k.accounts.includes(h.account)) {
        k.accounts.push(h.account)
        k.symbols.push(view.symbol)
      }
      if (c.revocable) k.revocable = true
    }
  }
  // A key's dollar figure = the most it can touch per holding (no double counting across its powers).
  for (const k of keyMap.values()) {
    let sum = 0
    for (const v of views) {
      if (!k.accounts.includes(v.holding.account)) continue
      const best = Math.max(
        0,
        ...v.controls.filter((c) => c.key === k.key && c.usd !== null).map((c) => c.usd as number),
      )
      sum += best
    }
    k.usd = sum
  }
  const tokenTotal = views.reduce((s, v) => s + (v.valueUsd ?? 0), 0)
  const touchableUsd = views.reduce((s, v) => s + (v.touchableUsd ?? 0), 0)
  views.sort((a, b) => (b.touchableUsd ?? -1) - (a.touchableUsd ?? -1) || (b.valueUsd ?? -1) - (a.valueUsd ?? -1))
  const keys = [...keyMap.values()].sort((a, b) => b.usd - a.usd || b.accounts.length - a.accounts.length)
  return {
    owner,
    totalUsd: tokenTotal + (solUsd ?? 0),
    touchableUsd,
    byPower,
    holdings: views,
    approvals: views.filter((v) => v.approval !== null),
    keys,
    unpricedCount,
    solUsd,
    sol: toUiString(input.lamports, 9),
  }
}
