// Local secret scan of every file git would commit, plus any extra folders passed as arguments
// (for example an unpacked APK or the JS bundle). No network. Exit 1 on a finding.
// Prints file:line and the rule name, never the matched text.
// Usage: node scripts/secret-scan.mjs [extraDir ...]
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const RULES = [
  ['private key block', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['CoinGecko key', /\bCG-[A-Za-z0-9]{20,}\b/],
  ['CG_API_KEY assignment', /CG_API_KEY\s*[:=]\s*["']?[A-Za-z0-9-]{12,}/],
  ['GitHub token', /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/],
  ['AWS key id', /\bAKIA[0-9A-Z]{16}\b/],
  ['Slack token', /\bxox[abpr]-[A-Za-z0-9-]{10,}/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['Stripe secret', /\b(sk|rk)_(live|test)_[A-Za-z0-9]{16,}\b/],
  ['Cloudflare API token', /CLOUDFLARE_API_TOKEN\s*[:=]\s*["']?[A-Za-z0-9_-]{30,}/],
  ['Helius key', /helius[^\s"']*[?&]api-key=[A-Za-z0-9-]{8,}/i],
  ['Solana keypair (64-byte array)', /\[\s*(\d{1,3}\s*,\s*){63}\d{1,3}\s*\]/],
  ['base58 secret key (87-88 chars)', /(?<![1-9A-HJ-NP-Za-km-z])[1-9A-HJ-NP-Za-km-z]{87,88}(?![1-9A-HJ-NP-Za-km-z])/],
  ['RPC URL with api-key', /https?:\/\/[^\s"']*[?&](api[-_]?key|token)=[A-Za-z0-9-]{8,}/i],
  ['keystore password', /(storePassword|keyPassword)\s*=\s*\S{6,}/],
  ['CHAT_PIN value', /CHAT_PIN\s*[:=]\s*["']?\d{4,}/],
]
const SKIP = [/(^|\/)package-lock\.json$/, /\.(png|jpg|webp|ttf|otf|woff2?|pdf|jar|so|dex|arsc|keystore|jks)$/i, /^scripts\/secret-scan\.mjs$/]
const MAX = 8 * 1024 * 1024

const tracked = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter(Boolean)
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p] })
const extra = process.argv.slice(2).filter(existsSync).flatMap(walk)
const files = [...new Set([...tracked, ...extra])].filter((f) => !SKIP.some((r) => r.test(f)) && existsSync(f) && statSync(f).size <= MAX)

let hits = 0
for (const f of files) {
  const lines = readFileSync(f, 'utf8').split('\n')
  lines.forEach((line, i) => {
    for (const [name, re] of RULES) if (re.test(line)) { hits++; console.log(`${f}:${i + 1}  ${name}`) }
  })
}
const bad = tracked.filter((f) => /(^|\/)(\.env|\.dev\.vars|keystore\.properties|local\.properties)$|\.log$|\.(jks|keystore|p12)$/.test(f))
for (const f of bad) { hits++; console.log(`${f}  should be gitignored`) }
console.log(`secret scan: ${files.length} files, ${hits} finding(s)`)
process.exit(hits ? 1 : 0)
