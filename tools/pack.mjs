import { build } from 'vite'
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { zipSync } from 'fflate'
import assert from 'node:assert/strict'

// Ship only the static build. The second build keeps the exact same game usable on file://.
const root = fileURLToPath(new URL('../', import.meta.url))
const files = {}
for (const path of await readdir(root + 'dist', { recursive: true, withFileTypes: true })) {
  if (!path.isFile()) continue
  const name = (path.parentPath + '/' + path.name).slice((root + 'dist/').length).replaceAll('\\', '/')
  assert.match(name, /^(index\.html|assets\/[\w-]+\.(js|css|webp|woff2|jpg))$/)
  files[name] = await readFile(path.parentPath + '/' + path.name)
}
assert.ok(files['index.html'].byteLength < 1_000_000)
const archive = zipSync(files, { level: 7 })
const output = await build({
  root,
  mode: 'offline',
  logLevel: 'error',
  build: { write: false, assetsInlineLimit: 10_000_000 },
})
const items = output.output
const js = items.filter((f) => f.type === 'chunk')
const css = items.filter((f) => f.fileName.endsWith('.css'))
assert.equal(js.length, 1)
assert.equal(css.length, 1)
assert.equal(items.length, 3)
let html = String(items.find((f) => f.fileName === 'index.html').source)
html = html
  .replace(
    /<script type="module"[^>]*src="[^"]+"><\/script>/,
    () => '<script type="module">' + js[0].code.replaceAll('</script', '<\\/script') + '</script>'
  )
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css[0].source + '</style>')
assert.ok(!html.includes('./assets/'))
assert.ok(html.includes('data:font/woff2') && html.includes('data:image/webp'))
await mkdir(root + 'delivery', { recursive: true })
await writeFile(root + 'delivery/trash-vs-garbage.html', html)
await writeFile(root + 'delivery/trash-vs-garbage-toy.zip', archive)
console.log(
  Object.keys(files).length,
  'static files · ZIP',
  archive.byteLength,
  'bytes · offline HTML',
  Buffer.byteLength(html),
  'bytes'
)
