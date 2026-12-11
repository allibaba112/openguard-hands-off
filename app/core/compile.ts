// Compile instructions into the exact unsigned wire bytes the wallet will sign (v0 message, no lookup tables).
import {
  address,
  appendTransactionMessageInstructions,
  type Blockhash,
  compileTransaction,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  getTransactionEncoder,
  type Instruction,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from '@solana/kit'

export interface PlainInstruction {
  programAddress: string
  accounts: { address: string; role: 0 | 1 | 2 | 3 }[]
  data: Uint8Array
}

export function compileUnsigned(
  feePayer: string,
  lifetime: { blockhash: string; lastValidBlockHeight: bigint },
  instructions: PlainInstruction[],
): { bytes: Uint8Array; base64: string } {
  const ixs = instructions.map(
    (ix) =>
      ({
        programAddress: address(ix.programAddress),
        accounts: ix.accounts.map((a) => ({ address: address(a.address), role: a.role })),
        data: ix.data,
      }) as unknown as Instruction,
  )
  const tx = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(address(feePayer), m),
    (m) =>
      setTransactionMessageLifetimeUsingBlockhash(
        { blockhash: lifetime.blockhash as Blockhash, lastValidBlockHeight: lifetime.lastValidBlockHeight },
        m,
      ),
    (m) => appendTransactionMessageInstructions(ixs, m),
    compileTransaction,
  )
  return { bytes: new Uint8Array(getTransactionEncoder().encode(tx)), base64: getBase64EncodedWireTransaction(tx) }
}
