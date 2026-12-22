// Run node render-firefly.mjs after changing the starter plane. Keep the
// render in source control so first paint and npm run build need no WebGL.
import { writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('https://game.test/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path !== '/') return route.fulfill({ path: '.' + path })
    return route.fulfill({
      contentType: 'text/html',
      body: `<script type="importmap">{"imports":{
        "three":"/node_modules/three/build/three.module.js",
        "three/addons/":"/node_modules/three/examples/jsm/"
      }}</script>`,
    })
  })
  await page.goto('https://game.test/')
  const image = await page.evaluate(async () => {
    const T = await import('three')
    const { airplane } = await import('/src/planes.js')
    const { aircraftLayer, sunlit, sunlight, lightPalette, lightDirection, shadowPass } = await import('/src/lighting.js')
    const scene = new T.Scene()
    const plane = airplane(0)
    plane.position.y = 500
    scene.add(plane)
    plane.traverse((part) => {
      if (part.name === 'navigation') part.material.opacity = 0.16
      if (!part.isMesh || part.material.transparent) return
      part.layers.enable(aircraftLayer)
      if (!part.material.isShaderMaterial) part.material = sunlit(part.material.clone())
    })

    // Clear daylight over the bay, with the same glass, paint and self-shadow as in flight.
    lightPalette(0, 0)
    const sky = new T.HemisphereLight(0xe0f2ff, 0x98b8e4, 1.85)
    sky.color.lerp(sunlight.skyPearl.value, 0.45).lerp(sunlight.skyShade.value, 0.13)
    sky.groundColor.lerp(sunlight.skyShade.value, 0.43)
    const sun = new T.DirectionalLight(0xffffff, 3.18)
    sun.color.copy(sunlight.skyBeam.value).multiplyScalar(1 / 1.32)
    lightDirection({ angle: 1.48, night: 0, twilight: 0 }, sun.position, sunlight.solar.value, sunlight.lunar.value)
    sunlight.sunDir.value.copy(sun.position)
    scene.add(sky, sun)

    // Frame the hub and wingtips in the 800 × 390 coordinates of the
    // animated propeller and trails in index.html. Leave the blades out.
    const camera = new T.PerspectiveCamera(16.42147, 800 / 390, 1, 100)
    const rad = Math.PI / 180
    camera.position.setFromSphericalCoords(17, 75 * rad, 126 * rad).add(plane.position)
    camera.lookAt(plane.position)
    camera.rotateZ(-13 * rad)
    camera.setViewOffset(800, 390, -21.55, 23.1, 800, 390)

    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
    const canvas = document.createElement('canvas')
    canvas.width = 1040
    canvas.height = 507
    renderer.setSize(canvas.width * 2, canvas.height * 2)
    const shadows = shadowPass(renderer, scene, new T.PerspectiveCamera())
    shadows(plane.position, false, 0)
    renderer.render(scene, camera)
    canvas.getContext('2d').drawImage(renderer.domElement, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/webp', 0.75).split(',')[1]
  })
  await writeFile('src/firefly.webp', Buffer.from(image, 'base64'))
} finally {
  await browser.close()
}
