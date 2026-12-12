// Display helpers. Everything here returns plain strings; the UI renders them as <Text>, never as HTML.

export function shortAddress(a: string, n = 4): string {
  if (typeof a !== 'string') return ''
  return a.length <= n * 2 + 1 ? a : `${a.slice(0, n)}…${a.slice(-n)}`
}

/** "$1,234.56", "$0.42", "<$0.01", "$1.2M". */
export function usd(v: number | null | undefined, opts: { compact?: boolean } = {}): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—'
  if (v === 0) return '$0'
  if (v > 0 && v < 0.01) return '<$0.01'
  if (opts.compact && Math.abs(v) >= 1_000_000) {
    const m = v / 1_000_000
    return `$${m.toLocaleString('en-US', { maximumFractionDigits: Math.abs(m) >= 100 ? 0 : Math.abs(m) >= 10 ? 1 : 2 })}M`
  }
  if (opts.compact && Math.abs(v) >= 10_000) {
    const k = v / 1000
    return `$${k.toLocaleString('en-US', { maximumFractionDigits: Math.abs(k) >= 100 ? 0 : 1 })}K`
  }
  return `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/** "1,234.5678" with at most 6 significant decimals, from an exact decimal string. */
export function amount(ui: string): string {
  if (!/^\d+(\.\d+)?$/.test(ui)) return ui
  const [w, f = ''] = ui.split('.')
  const whole = w.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const frac = f.slice(0, 6).replace(/0+$/, '')
  return frac ? `${whole}.${frac}` : whole
}

export function percent(part: number, total: number): string {
  if (!(total > 0) || !Number.isFinite(part)) return '0%'
  const p = (part / total) * 100
  if (p > 0 && p < 1) return '<1%'
  return `${Math.round(p)}%`
}

/** Strip control and bidi-override characters from third-party text (token names etc.) and cap its length. */
export function cleanText(s: unknown, max = 40): string {
  if (typeof s !== 'string') return ''
  // eslint-disable-next-line no-control-regex
  return s
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .trim()
    .slice(0, max)
}

/** "03:40" local time, or "11 Dec 03:40" when not today. */
export function clock(ms: number | null | undefined, now = Date.now()): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—'
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  const t = `${p(d.getHours())}:${p(d.getMinutes())}`
  const n = new Date(now)
  if (d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate()) return t
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${d.getDate()} ${M[d.getMonth()]} ${t}`
}
