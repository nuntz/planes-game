import { build } from 'vite'
import { readFile, writeFile } from 'node:fs/promises'

// One self-contained build also works when opened directly from the filesystem.
const result = await build({
  base: './',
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
  .source.replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>')
  .replace(/<script type="module"[^>]*><\/script>/, () => '<script type="module">' + script + '</script>')
  .replace(
    '</body>',
    () =>
      '<template id="licenses">' +
      licenses.join('\n\n').replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
      '</template></body>',
  )
await writeFile('dist/Planes.html', page)
