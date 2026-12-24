import { createHash } from 'node:crypto'
import { build, transformWithEsbuild } from 'vite'
import { readFile, writeFile } from 'node:fs/promises'
import { checkRelease, releaseNotes } from './release.js'
import { fr } from './src/fr.js'
import { es } from './src/es.js'

// The running game needs the incoming build's translations before it reloads.
const notes = JSON.parse(await readFile('src/release-notes.json', 'utf8'))
const keys = [...new Set([...Object.keys(fr), ...Object.keys(es)])]
const messages = new Map(keys.map((key, i) => [key, i]))

// One self-contained build also works when opened directly from the filesystem.
const result = await build({
  base: './',
  // Let the browser paint the inline loading screen before the game CSS (including
  // its fonts) arrives. The deferred module still waits for the stylesheet.
  plugins: [
    {
      // Ship the English lookup strings just once. Pair translations by
      // key so the two source catalogues can stay in independent order.
      name: 'shared-translation-keys',
      load(id) {
        if (id.endsWith('/src/es.js')) return "export { es } from './fr.js'"
        if (!id.endsWith('/src/fr.js')) return
        const rows = Array.from(keys, (key) => [key, fr[key], es[key]])
        return `export const fr = {}, es = {}, english = []
          for (const [key, french, spanish] of ${JSON.stringify(rows)}) {
            english.push(key)
            if (french != null) fr[key] = french
            if (spanish != null) es[key] = spanish
          }`
      },
      // Reuse long English sentences where they're referenced by the game.
      // Only replace literal expressions, never text inside HTML or shaders.
      transform(code, id) {
        if (!id.endsWith('.js') || !id.includes('/src/') || /\/(fr|es)\.js$/.test(id)) return
        const edits = []
        function visit(node, parent) {
          if (!node?.type) return
          if (node.type === 'Literal' && node.value?.length > 14 && messages.has(node.value)
              && parent.key !== node && parent.source !== node)
            edits.push(node)
          for (const child of Object.values(node)) {
            if (Array.isArray(child)) child.forEach(item => visit(item, node))
            else if (child?.type) visit(child, node)
          }
        }
        visit(this.parse(code))
        if (!edits.length) return
        for (const { start, end, value } of edits.sort((a, b) => b.start - a.start))
          code = code.slice(0, start) + 'english[' + messages.get(value) + ']' + code.slice(end)
        return "import { english } from './fr.js'\n" + code
      },
    },
    {
      name: 'loading-screen',
      async transformIndexHtml(html) {
        // Inline loading resources bypass Vite's normal minification.
        for (const [tag, ext] of [['style', 'css'], ['script', 'js']]) {
          const source = html.split('<' + tag + '>')[1].split('</' + tag + '>')[0]
          const { code } = await transformWithEsbuild(source, 'loading.' + ext, { minify: true, loader: ext })
          html = html.replace(source, () => code)
        }
        html = html.replace(/>\s+</g, '><')
        const sheet = html.match(/<link rel="stylesheet"[^>]*>/)[0]
        // Vite replaces the entry tag. Mark just the two required resources
        // so an injected script or stylesheet can't trip the loading screen.
        return html
          .replace(sheet, '')
          .replace('<script type="module"', '<script type="module" data-game')
          .replace('</body>', sheet.replace('>', ' data-game>') + '\n  </body>')
      },
    },
    {
      // Three registers every shader by name, even when its material is
      // tree-shaken. We use Phong and Lambert, so let Rollup drop the
      // shaders exclusive to unused materials, including normal visualizers,
      // dashed lines and ShadowMaterial (ordinary mesh shadows use shadowmap).
      name: 'unused-material-shaders',
      transform(code, id) {
        if (!id.endsWith('/three/build/three.module.js')) return
        // The club renders to a flat canvas with no XR sessions or
        // prefiltered environment maps. Leave the renderer hooks inert so
        // Rollup can discard those two optional Three subsystems.
        return code
          .replace('new WebXRManager( _this, _gl )', '({ enabled:false, isPresenting:false, getEnvironmentBlendMode(){}, addEventListener(){}, removeEventListener(){}, setAnimationLoop(){}, dispose(){} })')
          .replace('new WebGLCubeUVMaps( _this )', '({ get: texture => texture, dispose(){} })')
          .replace(/^\s*(?:lights_physical|envmap_physical|transmission|meshphysical|meshmatcap|meshtoon|lights_toon|gradientmap|meshnormal|linedashed|shadow|shadowmask)_\w+: [\w$]+,/gm, '')
      },
    },
    {
      // Minified code has line breaks only inside its templates. Drop the
      // indentation and comments of the shaders, which the minifier keeps, and
      // the spaces inside plain statements. Preprocessor lines need theirs.
      name: 'compact-shaders',
      generateBundle(options, bundle) {
        for (const chunk of Object.values(bundle))
          if (chunk.type === 'chunk')
            chunk.code = chunk.code
              .replace(/\n[ \t]+/g, '\n')
              .replace(/\n\/\/[^\n]*/g, '')
              .replace(/(?<=\n)[^\n#"'`$<>\\][^\n"'`$\\]*[;{](?=\n)/g, (line) =>
                line.replace(/ *([(),=*;<>\[\]?:%/]) */g, '$1'))
              // Keep preprocessor lines and includes on their own lines.
              .replace(/(?<=[;{}])\n(?=[a-zA-Z}])/g, '')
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
  .source.replace(/<link rel="(?:manifest|apple-touch-icon|icon)"[^>]*>/g, '')
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>')
  .replace(/<script type="module"[^>]*><\/script>/, () => '<script type="module" data-game>' + script + '</script>')
  .replace(
    '</body>',
    () =>
      '<template id="licenses">' +
      // Both fonts come with the same licence text.
      [...new Set(licenses)].join('\n\n').replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
      '</template></body>',
  )
await writeFile('dist/AzureAirClub.html', page)

// Cache exactly the hosted build. AzureAirClub.html stays independent of the site.
const files = result.output.map((entry) => entry.fileName)
files.push('manifest.webmanifest', 'planes-192.png', 'planes-512.png')
const worker = `const notes = ${JSON.stringify(notes)}\n` + await readFile('src/service-worker.js', 'utf8')
const hash = createHash('sha256').update(worker)
for (const file of files) hash.update(file).update(await readFile('dist/' + file))
const assets = files.map((file) => (file === 'index.html' ? './' : file))
const version = hash.digest('hex').slice(0, 16)
const candidate = `const version = '${version}', assets = ${JSON.stringify(assets)}\n` + worker
if (process.argv.includes('--check-release')) {
  const live = await fetch('https://azureair.club/sw.js', {
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  })
  if (!live.ok) throw new Error(`Cannot check live release notes (HTTP ${live.status})`)
  checkRelease(await live.text(), candidate)
  console.log('Release notes checked against azureair.club')
} else releaseNotes(candidate)
await writeFile('dist/sw.js', candidate)
