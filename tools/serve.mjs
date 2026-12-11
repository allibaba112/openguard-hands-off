// Tiny static server for the web export (single-page fallback). Dev harness only.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
const root = process.argv[2]
const port = Number(process.argv[3] || 8099)
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.ttf': 'font/ttf' }
createServer(async (req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
  let f = join(root, p)
  try {
    if (!(await stat(f)).isFile()) throw 0
  } catch {
    f = join(root, 'index.html')
  }
  res.setHeader('content-type', types[extname(f)] || 'application/octet-stream')
  res.end(await readFile(f))
}).listen(port, () => console.log('serving', root, port))
