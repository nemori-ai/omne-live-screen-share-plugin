// Serves a directory of pages, and documents to a Collabora over WOPI, for the arenas that need one.
// usage: node serve.mjs --root <dir> --port <n> [--wopi <file>...]
import { createReadStream, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
}

const given = {}
const rest = []
for (const word of process.argv.slice(2)) {
  if (word.startsWith('--')) rest.push(word.slice(2))
  else if (rest.length > 0) (given[rest.at(-1)] ??= []).push(word)
}
const root = given.root?.[0] ?? '.'
const port = Number(given.port?.[0] ?? 9981)
const documents = given.wopi ?? []

createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost')
  const wopi = /^\/wopi\/files\/(\d+)(\/contents)?$/u.exec(url.pathname)
  if (wopi !== null) {
    const file = documents[Number(wopi[1])]
    if (file === undefined) {
      response.writeHead(404).end()
      return
    }
    if (wopi[2] !== undefined) {
      if (request.method === 'POST') {
        // An editor may try to save; an arena is read-only, so take it and change nothing.
        response.writeHead(200, { 'content-type': 'application/json' }).end('{}')
        return
      }
      response.writeHead(200, { 'content-type': 'application/octet-stream' })
      createReadStream(file).pipe(response)
      return
    }
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(
      JSON.stringify({
        BaseFileName: file.split('/').pop(),
        Size: statSync(file).size,
        OwnerId: 'bench',
        UserId: 'bench',
        UserFriendlyName: 'Bench',
        UserCanWrite: false,
        UserCanNotWriteRelative: true,
        DisablePrint: false,
        PostMessageOrigin: 'http://localhost',
        LastModifiedTime: statSync(file).mtime.toISOString(),
      }),
    )
    return
  }
  const name = url.pathname === '/' ? '/index.html' : url.pathname
  const at = join(root, normalize(name).replace(/^(\.\.[/\\])+/u, ''))
  try {
    const bytes = readFileSync(at)
    response.writeHead(200, { 'content-type': TYPES[extname(at)] ?? 'application/octet-stream' })
    response.end(bytes)
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain' }).end('not here')
  }
}).listen(port, () => console.log(`serving ${root} on ${port}`))
