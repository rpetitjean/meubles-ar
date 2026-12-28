import { createServer } from 'node:http'
import { createServer as createSecureServer } from 'node:https'
import { readFileSync, createReadStream, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { extname, join } from 'node:path'

const root = fileURLToPath(new URL('.', import.meta.url))
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary', '.usdz': 'model/vnd.usdz+zip', '.txt': 'text/plain',
  '.enc': 'application/octet-stream'
}

function serve(req, res) {
  function fail(code) { res.writeHead(code).end() }
  if (!['GET', 'HEAD'].includes(req.method)) return fail(405)
  const path = req.url.split('?')[0]
  const file = path === '/' ? 'index.html' : path.slice(1)
  if (/^SolitaireExtension\.(glb|usdz)$/i.test(file)) return fail(404)
  const type = types[extname(file)]
  if (!type || !/^(vendor\/)?[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(file)) return fail(404)
  const filename = join(root, file)
  const stats = statSync(filename, {throwIfNoEntry: false})
  if (!stats?.isFile()) return fail(404)
  const size = stats.size
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' }
  let start = 0, end = size - 1
  const match = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/)
  if (match) {
    start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
    if (match[1] && match[2]) end = Math.min(end, Number(match[2]))
    if (start > end) return res.writeHead(416, {'Content-Range': 'bytes */' + size}).end()
    headers['Content-Range'] = `bytes ${start}-${end}/${size}`
  }
  headers['Content-Length'] = end - start + 1
  res.writeHead(match ? 206 : 200, headers)
  if (req.method === 'HEAD') return res.end()
  createReadStream(filename, {start, end}).on('error', () => res.destroy()).pipe(res)
}

const {TLS_KEY, TLS_CERT, PORT, HOST} = process.env
if (!!TLS_KEY !== !!TLS_CERT) throw new Error('Provide both TLS_KEY and TLS_CERT.')
const server = TLS_KEY
  ? createSecureServer({key: readFileSync(TLS_KEY), cert: readFileSync(TLS_CERT)}, serve)
  : createServer(serve)
const host = HOST || '127.0.0.1'
server.listen(Number(PORT || 5173), host, () => {
  console.log(`Meubles is running at ${TLS_KEY ? 'https' : 'http'}://${host}:${server.address().port}/`)
})
