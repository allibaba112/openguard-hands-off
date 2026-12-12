// Pure-JS SHA-512 and Ed25519 signature verification (RFC 8032), built on BigInt.
// Used to prove the wallet's signature is valid over the exact message it returned, without relying on
// WebCrypto (crypto.subtle), which Hermes release builds only get through a native polyfill.
// Verification only: no secret keys are ever handled here.

const M64 = (1n << 64n) - 1n
const K512 = [
  '428a2f98d728ae22',
  '7137449123ef65cd',
  'b5c0fbcfec4d3b2f',
  'e9b5dba58189dbbc',
  '3956c25bf348b538',
  '59f111f1b605d019',
  '923f82a4af194f9b',
  'ab1c5ed5da6d8118',
  'd807aa98a3030242',
  '12835b0145706fbe',
  '243185be4ee4b28c',
  '550c7dc3d5ffb4e2',
  '72be5d74f27b896f',
  '80deb1fe3b1696b1',
  '9bdc06a725c71235',
  'c19bf174cf692694',
  'e49b69c19ef14ad2',
  'efbe4786384f25e3',
  '0fc19dc68b8cd5b5',
  '240ca1cc77ac9c65',
  '2de92c6f592b0275',
  '4a7484aa6ea6e483',
  '5cb0a9dcbd41fbd4',
  '76f988da831153b5',
  '983e5152ee66dfab',
  'a831c66d2db43210',
  'b00327c898fb213f',
  'bf597fc7beef0ee4',
  'c6e00bf33da88fc2',
  'd5a79147930aa725',
  '06ca6351e003826f',
  '142929670a0e6e70',
  '27b70a8546d22ffc',
  '2e1b21385c26c926',
  '4d2c6dfc5ac42aed',
  '53380d139d95b3df',
  '650a73548baf63de',
  '766a0abb3c77b2a8',
  '81c2c92e47edaee6',
  '92722c851482353b',
  'a2bfe8a14cf10364',
  'a81a664bbc423001',
  'c24b8b70d0f89791',
  'c76c51a30654be30',
  'd192e819d6ef5218',
  'd69906245565a910',
  'f40e35855771202a',
  '106aa07032bbd1b8',
  '19a4c116b8d2d0c8',
  '1e376c085141ab53',
  '2748774cdf8eeb99',
  '34b0bcb5e19b48a8',
  '391c0cb3c5c95a63',
  '4ed8aa4ae3418acb',
  '5b9cca4f7763e373',
  '682e6ff3d6b2b8a3',
  '748f82ee5defb2fc',
  '78a5636f43172f60',
  '84c87814a1f0ab72',
  '8cc702081a6439ec',
  '90befffa23631e28',
  'a4506cebde82bde9',
  'bef9a3f7b2c67915',
  'c67178f2e372532b',
  'ca273eceea26619c',
  'd186b8c721c0c207',
  'eada7dd6cde0eb1e',
  'f57d4f7fee6ed178',
  '06f067aa72176fba',
  '0a637dc5a2c898a6',
  '113f9804bef90dae',
  '1b710b35131c471b',
  '28db77f523047d84',
  '32caab7b40c72493',
  '3c9ebe0a15c9bebc',
  '431d67c49c100d4c',
  '4cc5d4becb3e42b6',
  '597f299cfc657e2a',
  '5fcb6fab3ad6faec',
  '6c44198c4a475817',
].map((h) => BigInt('0x' + h))
const H0 = [
  '6a09e667f3bcc908',
  'bb67ae8584caa73b',
  '3c6ef372fe94f82b',
  'a54ff53a5f1d36f1',
  '510e527fade682d1',
  '9b05688c2b3e6c1f',
  '1f83d9abfb41bd6b',
  '5be0cd19137e2179',
].map((h) => BigInt('0x' + h))
const rotr = (x: bigint, n: bigint) => ((x >> n) | (x << (64n - n))) & M64

export function sha512(msg: Uint8Array): Uint8Array {
  const len = msg.length
  const total = Math.ceil((len + 17) / 128) * 128
  const buf = new Uint8Array(total)
  buf.set(msg)
  buf[len] = 0x80
  const dv = new DataView(buf.buffer)
  // 128-bit big-endian bit length (messages here are far below 2^53 bits).
  dv.setUint32(total - 8, Math.floor((len * 8) / 2 ** 32))
  dv.setUint32(total - 4, (len * 8) >>> 0)
  const h = H0.slice()
  const w = new Array<bigint>(80)
  for (let off = 0; off < total; off += 128) {
    for (let i = 0; i < 16; i++) w[i] = dv.getBigUint64(off + i * 8)
    for (let i = 16; i < 80; i++) {
      const s0 = rotr(w[i - 15], 1n) ^ rotr(w[i - 15], 8n) ^ (w[i - 15] >> 7n)
      const s1 = rotr(w[i - 2], 19n) ^ rotr(w[i - 2], 61n) ^ (w[i - 2] >> 6n)
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) & M64
    }
    let [a, b, c, d, e, f, g, hh] = h
    for (let i = 0; i < 80; i++) {
      const S1 = rotr(e, 14n) ^ rotr(e, 18n) ^ rotr(e, 41n)
      const ch = (e & f) ^ (~e & M64 & g)
      const t1 = (hh + S1 + ch + K512[i] + w[i]) & M64
      const S0 = rotr(a, 28n) ^ rotr(a, 34n) ^ rotr(a, 39n)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const t2 = (S0 + maj) & M64
      hh = g
      g = f
      f = e
      e = (d + t1) & M64
      d = c
      c = b
      b = a
      a = (t1 + t2) & M64
    }
    const add = [a, b, c, d, e, f, g, hh]
    for (let i = 0; i < 8; i++) h[i] = (h[i] + add[i]) & M64
  }
  const out = new Uint8Array(64)
  const odv = new DataView(out.buffer)
  h.forEach((x, i) => odv.setBigUint64(i * 8, x))
  return out
}

const P = (1n << 255n) - 19n
const L = (1n << 252n) + 27742317777372353535851937790883648493n
const mod = (a: bigint, m = P) => {
  const r = a % m
  return r >= 0n ? r : r + m
}
function pow(b: bigint, e: bigint, m = P): bigint {
  let r = 1n
  b = mod(b, m)
  while (e > 0n) {
    if (e & 1n) r = (r * b) % m
    b = (b * b) % m
    e >>= 1n
  }
  return r
}
const inv = (a: bigint) => pow(a, P - 2n)
const D = mod(-121665n * inv(121666n))
const SQRT_M1 = pow(2n, (P - 1n) / 4n)

type Pt = [bigint, bigint, bigint, bigint] // extended coordinates X, Y, Z, T
const ZERO: Pt = [0n, 1n, 1n, 0n]
const BASE_Y = mod(4n * inv(5n))

function recoverX(y: bigint, sign: number): bigint | null {
  const y2 = (y * y) % P
  const x2 = mod((y2 - 1n) * inv(D * y2 + 1n))
  if (x2 === 0n) return sign ? null : 0n
  let x = pow(x2, (P + 3n) / 8n)
  if (mod(x * x - x2) !== 0n) x = mod(x * SQRT_M1)
  if (mod(x * x - x2) !== 0n) return null
  if (Number(x & 1n) !== sign) x = P - x
  return x
}

function decode(bytes: Uint8Array): Pt | null {
  if (bytes.length !== 32) return null
  let y = 0n
  for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(bytes[i])
  const sign = Number(y >> 255n)
  y &= (1n << 255n) - 1n
  if (y >= P) return null
  const x = recoverX(y, sign)
  if (x === null) return null
  return [x, y, 1n, (x * y) % P]
}

function add(p: Pt, q: Pt): Pt {
  const A = ((p[1] - p[0]) * (q[1] - q[0])) % P
  const B = ((p[1] + p[0]) * (q[1] + q[0])) % P
  const C = (2n * D * p[3] * q[3]) % P
  const Dd = (2n * p[2] * q[2]) % P
  const E = B - A
  const F = Dd - C
  const G = Dd + C
  const H = B + A
  return [mod(E * F), mod(G * H), mod(F * G), mod(E * H)]
}

function mul(p: Pt, k: bigint): Pt {
  let r = ZERO
  let q = p
  while (k > 0n) {
    if (k & 1n) r = add(r, q)
    q = add(q, q)
    k >>= 1n
  }
  return r
}

const eqPt = (p: Pt, q: Pt) => mod(p[0] * q[2] - q[0] * p[2]) === 0n && mod(p[1] * q[2] - q[1] * p[2]) === 0n
const B: Pt = (() => {
  const x = recoverX(BASE_Y, 0) as bigint
  return [x, BASE_Y, 1n, (x * BASE_Y) % P]
})()

const leToBig = (b: Uint8Array) => {
  let n = 0n
  for (let i = b.length - 1; i >= 0; i--) n = (n << 8n) | BigInt(b[i])
  return n
}

/** RFC 8032 Ed25519 verify: [S]B = R + [h]A, with S < L and both points canonical. Never throws. */
export function ed25519Verify(signature: Uint8Array, message: Uint8Array, publicKey: Uint8Array): boolean {
  try {
    if (signature.length !== 64 || publicKey.length !== 32) return false
    const R = decode(signature.slice(0, 32))
    const A = decode(publicKey)
    if (!R || !A) return false
    const S = leToBig(signature.slice(32))
    if (S >= L) return false
    const input = new Uint8Array(64 + message.length)
    input.set(signature.slice(0, 32), 0)
    input.set(publicKey, 32)
    input.set(message, 64)
    const h = mod(leToBig(sha512(input)), L)
    return eqPt(mul(B, S), add(R, mul(A, h)))
  } catch {
    return false
  }
}
