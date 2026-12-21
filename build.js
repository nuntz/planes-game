import { createHash } from 'node:crypto'
import { build } from 'vite'
import { readFile, writeFile } from 'node:fs/promises'
import { languages } from './src/i18n.js'

// The running game needs the incoming build's translations before it reloads.
const notes = JSON.parse(await readFile('src/release-notes.json', 'utf8'))
for (const language of languages) {
  const lines = notes[language]
  if (!Array.isArray(lines) || !lines.length || !lines.every((line) => typeof line === 'string' && line.trim()))
    throw new Error('Missing release notes for ' + language)
}

// One self-contained build also works when opened directly from the filesystem.
const result = await build({
  base: './',
  // Let the browser paint the inline loading screen before the game CSS (including
  // its fonts) arrives. The deferred module still waits for the stylesheet.
  plugins: [
    {
      name: 'loading-screen',
      transformIndexHtml(html) {
        const sheet = html.match(/<link rel="stylesheet"[^>]*>/)[0]
        // Vite replaces the entry tag. Mark just the two required resources
        // so an injected script or stylesheet can't trip the loading screen.
        return html
          .replace(sheet, '')
          .replace('<script type="module"', '<script type="module" data-game')
          .replace('</body>', sheet.replace('>', ' data-game>') + '\n  </body>')
      },
    },
  ],
  build: { assetsInlineLimit: 100000, modulePreload: false, chunkSizeWarningLimit: 800 },
})
const get = (ext) => result.output.find((f) => f.fileName.endsWith(ext))
const css = get('.css').source
const script = get('.js').code.replaceAll('</script', '<\\/script')
const licenses = await Promise.all(
  ['three', '@fontsource-variable/figtree', '@fontsource/barlow-condensed'].map((pkg) =>
    readFile('node_modules/' + pkg + '/LICENSE', 'utf8'),
  ),
)
const page = get('index.html')
  .source.replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]*>/g, '')
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>')
  .replace(/<script type="module"[^>]*><\/script>/, () => '<script type="module" data-game>' + script + '</script>')
  .replace(
    '</body>',
    () =>
      '<template id="licenses">' +
      licenses.join('\n\n').replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
      '</template></body>',
  )
await writeFile('dist/Planes.html', page)

// Cache exactly the hosted build. Planes.html stays independent of the site.
const files = result.output.map((entry) => entry.fileName)
files.push('manifest.webmanifest', 'planes-192.png', 'planes-512.png')
const worker = `const notes = ${JSON.stringify(notes)}\n` + await readFile('src/service-worker.js', 'utf8')
const hash = createHash('sha256').update(worker)
for (const file of files) hash.update(file).update(await readFile('dist/' + file))
const assets = files.map((file) => (file === 'index.html' ? './' : file))
await writeFile(
  'dist/sw.js',
  `const version = '${hash.digest('hex').slice(0, 16)}', assets = ${JSON.stringify(assets)}\n` + worker,
)
