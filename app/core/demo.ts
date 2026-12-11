// Devnet-only "create a test approval" so judges can see a real approval appear and then revoke it.
// It wraps a tiny amount of devnet SOL and approves a throwaway key (whose secret is discarded) as delegate.
import { TOKEN_PROGRAM } from './holdings'
import { WSOL_MINT } from './known'
import { parseTransaction } from './txparse'

export const ATA_PROGRAM = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'
export const SYSTEM_PROGRAM = '11111111111111111111111111111111'
export const DEMO_LAMPORTS = 2_000_000n // 0.002 devnet SOL
export const DEMO_ALLOWANCE = 1_000_000n // 0.001 wSOL
export const DEVNET_GENESIS = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG'

function u64le(n: bigint): number[] {
  const out: number[] = []
  for (let i = 0; i < 8; i++) out.push(Number((n >> BigInt(8 * i)) & 0xffn))
  return out
}
const eq = (a: Uint8Array, b: number[]) => a.length === b.length && a.every((x, i) => x === b[i])

export function checkDemoApprovalTransaction(
  bytes: Uint8Array,
  p: { owner: string; ata: string; delegate: string },
): { ok: boolean; problems: string[] } {
  const problems: string[] = []
  let t
  try {
    t = parseTransaction(bytes)
  } catch (e) {
    return { ok: false, problems: [(e as Error).message] }
  }
  if (t.numRequiredSignatures !== 1 || t.feePayer !== p.owner) problems.push('Only your wallet may sign and pay')
  if (t.addressTableLookups) problems.push('Uses lookup tables')
  const want = [
    { programId: ATA_PROGRAM, accounts: [p.owner, p.ata, p.owner, WSOL_MINT, SYSTEM_PROGRAM, TOKEN_PROGRAM], data: [1] },
    { programId: SYSTEM_PROGRAM, accounts: [p.owner, p.ata], data: [2, 0, 0, 0, ...u64le(DEMO_LAMPORTS)] },
    { programId: TOKEN_PROGRAM, accounts: [p.ata], data: [17] },
    { programId: TOKEN_PROGRAM, accounts: [p.ata, p.delegate, p.owner], data: [4, ...u64le(DEMO_ALLOWANCE)] },
  ]
  if (t.instructions.length !== want.length) problems.push('Unexpected number of instructions')
  t.instructions.forEach((ix, i) => {
    const w = want[i]
    if (!w) return
    if (ix.programId !== w.programId || !eq(ix.data, w.data) || ix.accounts.join() !== w.accounts.join())
      problems.push(`Instruction ${i + 1} is not the expected demo step`)
  })
  return { ok: problems.length === 0, problems }
}

const R = { READONLY: 0, WRITABLE: 1, READONLY_SIGNER: 2, WRITABLE_SIGNER: 3 } as const
export interface DemoInstruction {
  programAddress: string
  accounts: { address: string; role: 0 | 1 | 2 | 3 }[]
  data: Uint8Array
}

/** The four devnet steps: create wSOL account (idempotent), fund it, sync, approve the throwaway delegate. */
export function buildDemoApprovalInstructions(p: { owner: string; ata: string; delegate: string }): DemoInstruction[] {
  if (p.delegate === p.owner || p.ata === p.owner) throw new Error('bad demo accounts')
  return [
    {
      programAddress: ATA_PROGRAM,
      accounts: [
        { address: p.owner, role: R.WRITABLE_SIGNER },
        { address: p.ata, role: R.WRITABLE },
        { address: p.owner, role: R.READONLY },
        { address: WSOL_MINT, role: R.READONLY },
        { address: SYSTEM_PROGRAM, role: R.READONLY },
        { address: TOKEN_PROGRAM, role: R.READONLY },
      ],
      data: new Uint8Array([1]),
    },
    {
      programAddress: SYSTEM_PROGRAM,
      accounts: [
        { address: p.owner, role: R.WRITABLE_SIGNER },
        { address: p.ata, role: R.WRITABLE },
      ],
      data: new Uint8Array([2, 0, 0, 0, ...u64le(DEMO_LAMPORTS)]),
    },
    { programAddress: TOKEN_PROGRAM, accounts: [{ address: p.ata, role: R.WRITABLE }], data: new Uint8Array([17]) },
    {
      programAddress: TOKEN_PROGRAM,
      accounts: [
        { address: p.ata, role: R.WRITABLE },
        { address: p.delegate, role: R.READONLY },
        { address: p.owner, role: R.READONLY_SIGNER },
      ],
      data: new Uint8Array([4, ...u64le(DEMO_ALLOWANCE)]),
    },
  ]
}
