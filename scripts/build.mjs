import * as esbuild from 'esbuild'
import { rimraf } from 'rimraf'
import stylePlugin from 'esbuild-style-plugin'
import autoprefixer from 'autoprefixer'
import tailwindcss from 'tailwindcss'
import fs from 'node:fs'
import path from 'node:path'
import { createServer, request as httpRequest } from 'node:http'

const args = process.argv.slice(2)
const isProd = args[0] === '--production'

await rimraf('dist')

/**
 * Minimal .env parser (no extra dependency).
 * Reads the root .env file so VITE_* values are injected into the
 * bundle at build time. Comment/uncomment a block in .env to switch
 * between LOCAL / TESTING / LIVE, then rebuild.
 */
function loadEnvFile(filePath) {
  const env = {}
  if (!fs.existsSync(filePath)) return env

  const raw = fs.readFileSync(filePath, 'utf8')
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue

    const eq = trimmed.indexOf('=')
    if (eq === -1) continue

    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()

    // Strip surrounding single/double quotes
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    env[key] = value
  }
  return env
}

const env = loadEnvFile(path.resolve(process.cwd(), '.env'))

// Inject VITE_* vars + standard env flags as import.meta.env.*
const define = {
  'import.meta.env.PROD': isProd ? 'true' : 'false',
  'import.meta.env.DEV': isProd ? 'false' : 'true',
  'import.meta.env.MODE': JSON.stringify(isProd ? 'production' : 'development'),
}
for (const [key, value] of Object.entries(env)) {
  if (key.startsWith('VITE_')) {
    define[`import.meta.env.${key}`] = JSON.stringify(value)
  }
}

/**
 * @type {esbuild.BuildOptions}
 */
const esbuildOpts = {
  color: true,

  entryPoints: [
    'src/main.tsx',
    'index.html',
    'src/public/logo.jpg',
  ],

  outdir: 'dist',

  entryNames: '[name]',

  chunkNames: 'chunks/[name]-[hash]',

  assetNames: '[name]',

  write: true,

  define,

  bundle: true,

  format: 'esm',

  // Avoid dozens of startup requests for shared chunks, which can exhaust browser resources.
  splitting: false,

  sourcemap: false,

  minify: true,

  treeShaking: true,

  jsx: 'automatic',

  loader: {
    '.html': 'copy',
    '.png': 'file',
    '.jpg': 'file',
    '.jpeg': 'file',
  },

  plugins: [
    stylePlugin({
      postcss: {
        plugins: [
          tailwindcss,
          autoprefixer,
        ],
      },
    }),
  ],
}

/**
 * Production-only rewrite of dist/index.html.
 *
 *  - drops the esbuild live-reload snippet, which only works against the
 *    dev server and otherwise fires a failing /esbuild request on every load
 *  - loads /app-config.js before the bundle so the API base URL is resolved
 *    when the container starts (see src/config/api.ts -> getRuntimeApiUrl)
 *    instead of being frozen into main.js at build time
 */
async function prepareProductionHtml() {
  const htmlPath = path.resolve('dist', 'index.html')
  let html = await fs.promises.readFile(htmlPath, 'utf8')

  html = html.replace(
    /[ \t]*<script>\s*new EventSource\(['"]\/esbuild['"]\)[\s\S]*?<\/script>\r?\n?/g,
    ''
  )

  html = html.replace(
    /<script type="module" src="main\.js"><\/script>/,
    '<script src="/app-config.js"></script>\n    <script type="module" src="main.js"></script>'
  )

  await fs.promises.writeFile(htmlPath, html)
}

if (isProd) {
  await esbuild.build(esbuildOpts)
  await prepareProductionHtml()
} else {
  const ctx =
    await esbuild.context(esbuildOpts)

  await ctx.watch()

  const { port: esbuildPort } =
    await ctx.serve({ port: 8001, host: '127.0.0.1' })

  const server = createServer((incoming, outgoing) => {
    const upstream = httpRequest(
      {
        hostname: '127.0.0.1',
        port: esbuildPort,
        path: incoming.url,
        method: incoming.method,
        headers: { ...incoming.headers, host: `127.0.0.1:${esbuildPort}` },
      },
      (response) => {
        outgoing.writeHead(response.statusCode ?? 502, response.headers)
        response.pipe(outgoing)
      },
    )

    upstream.on('error', (error) => {
      console.error('Cocoper development server proxy failed:', error)
      if (!outgoing.headersSent) outgoing.writeHead(502)
      outgoing.end('Cocoper development server is unavailable.')
    })

    incoming.pipe(upstream)
  })

  server.on('error', (error) => {
    console.error('Cocoper LAN server failed:', error)
    process.exitCode = 1
  })

  server.listen(8000, '0.0.0.0', () => {
    console.log('Cocoper is available at http://<this-computer-ip>:8000')
  })
}