// Test-only helpers: deterministic addresses and jsonParsed builders.
import { base58Encode } from './base58'
import { TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from './holdings'

export function addr(seed: number): string {
  const b = new Uint8Array(32)
  for (let i = 0; i < 32; i++) b[i] = (seed * 31 + i * 7 + 1) & 0xff
  b[0] = (seed & 0x7f) + 1 // never all-zero
  return base58Encode(b)
}

export const OWNER = addr(1)
export const BLOCKHASH = { blockhash: addr(99), lastValidBlockHeight: 1000n }

export function tokenAccount(p: {
  pubkey: string
  mint: string
  owner?: string
  amount: string
  decimals: number
  delegate?: string
  delegated?: string
  program?: string
  state?: string
}) {
  return {
    pubkey: p.pubkey,
    account: {
      owner: p.program ?? TOKEN_PROGRAM,
      lamports: 2039280,
      executable: false,
      data: {
        program: p.program === TOKEN_2022_PROGRAM ? 'spl-token-2022' : 'spl-token',
        parsed: {
          type: 'account',
          info: {
            mint: p.mint,
            owner: p.owner ?? OWNER,
            state: p.state ?? 'initialized',
            isNative: false,
            tokenAmount: { amount: p.amount, decimals: p.decimals, uiAmountString: '' },
            ...(p.delegate ? { delegate: p.delegate, delegatedAmount: { amount: p.delegated ?? '0', decimals: p.decimals } } : {}),
          },
        },
      },
    },
  }
}

export function mintAccount(p: { freeze?: string; mint?: string; decimals?: number; program?: string; extensions?: unknown[] }) {
  return {
    owner: p.program ?? TOKEN_PROGRAM,
    data: {
      parsed: {
        type: 'mint',
        info: {
          decimals: p.decimals ?? 6,
          supply: '1000000000',
          isInitialized: true,
          freezeAuthority: p.freeze ?? null,
          mintAuthority: p.mint ?? null,
          ...(p.extensions ? { extensions: p.extensions } : {}),
        },
      },
    },
  }
}
