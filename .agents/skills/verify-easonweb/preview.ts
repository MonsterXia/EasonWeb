import { createHash, randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises'
import { createConnection } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { FullConfig } from '@playwright/test'
import { build, preview, type PreviewServer } from 'vite'

const port = 4173

// Check both loopback families before building. Never send HTTP to an existing listener.
function occupied(host: string) {
  return new Promise<boolean>((resolve, reject) => {
    const socket = createConnection({ host, port })
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', (error: NodeJS.ErrnoException) => {
      if (
        ['ECONNREFUSED', 'EAFNOSUPPORT', 'EADDRNOTAVAIL', 'ENETUNREACH'].includes(error.code ?? '')
      )
        resolve(false)
      else reject(error)
    })
  })
}

export default async function start(config: FullConfig) {
  const url = config.projects[0]!.use.baseURL
  if (url !== 'http://localhost:4173') throw new Error('Check the origin in tests/e2e/fixtures.ts')
  if ((await occupied('127.0.0.1')) || (await occupied('::1')))
    throw new Error('Port 4173 is busy. Leave the other server alone and retry later.')

  const root = await realpath(tmpdir())
  const outDir = await mkdtemp(join(root, 'easonweb-preview-'))
  let server: PreviewServer | undefined
  let escaped = 0
  async function cleanup() {
    try {
      await server?.close()
    } finally {
      if (dirname(outDir) !== root || (await realpath(outDir)) !== outDir)
        throw new Error('Unexpected preview path, refusing cleanup')
      await rm(outDir, { recursive: true, maxRetries: 3 })
    }
    if (server?.httpServer.listening || escaped)
      throw new Error('Preview still running or API requests reached the static server')
    console.log('[cleanup] preview closed, temporary build removed, API requests at server: 0')
  }

  try {
    const revision = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      encoding: 'utf8',
    }).trim()
    console.log('[proof]', config.projects[0]!.outputDir)
    console.log('[build]', revision, outDir)
    process.env.EASONWEB_REVISION = revision
    process.env.VITE_API_BASE_URL = '/api'
    await build({ build: { outDir }, logLevel: 'error' })
    const html = await readFile(join(outDir, 'index.html'))
    process.env.EASONWEB_INDEX_SHA = createHash('sha256').update(html).digest('hex')
    const owner = (process.env.EASONWEB_PREVIEW = randomUUID())
    // Use the actual project build, but serve only static files with no API proxy.
    server = await preview({
      configFile: false,
      publicDir: false,
      build: { outDir },
      preview: { host: 'localhost', port, strictPort: true, headers: { 'X-Eason-Verify': owner } },
    })
    server.httpServer.on('request', (req) => {
      if (/^\/api(?:[/?]|$)/.test(req.url ?? '')) escaped++
    })
    return cleanup
  } catch (error) {
    await cleanup()
    throw error
  }
}
