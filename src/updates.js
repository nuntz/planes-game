import { $, icon } from './hud.js'
import { language, tr } from './i18n.js'

export function gameUpdates(persist, pauseChanged) {
  const dialog = document.createElement('dialog')
  dialog.id = 'update'
  dialog.setAttribute('aria-labelledby', 'updateTitle')
  let release, loading

  function bindSettings() {
    const button = $('reviewUpdate')
    if (!button) return
    button.hidden = !release
    button.onclick = show
  }

  function show() {
    clearTimeout(loading)
    loading = null
    dialog.innerHTML = `
      <div class="row">${icon('plane')} ${tr('Update available')}</div>
      <h1 id="updateTitle">${tr('What’s new')}</h1>
      <ul></ul>
      <p role="status"></p>
      <div class="updateActions">
        <button class="secondary" autofocus>${tr('Later')}</button>
        <button class="primary">${icon('reset')}${tr('Load update')}</button>
      </div>`
    for (const line of release.notes[language] ?? release.notes.en) {
      const item = document.createElement('li')
      item.textContent = line
      dialog.querySelector('ul').append(item)
    }
    dialog.querySelector('.secondary').onclick = () => dialog.close()
    dialog.querySelector('.primary').onclick = load
    if (dialog.open) {
      // A newer release replaced the one already on screen.
      dialog.querySelector('.secondary').focus()
    } else {
      dialog.showModal()
      pauseChanged()
    }
  }

  function load() {
    const status = dialog.querySelector('p')
    if (!persist()) {
      status.textContent = tr('Progress could not be saved on this device')
      return
    }
    // Another open tab may already have activated the release.
    if (navigator.serviceWorker.controller === release.worker) return location.reload()
    const button = dialog.querySelector('.primary')
    button.disabled = true
    status.textContent = tr('Loading update…')
    function failed() {
      clearTimeout(loading)
      loading = null
      button.disabled = false
      status.textContent = tr('Could not load the update. Try again.')
    }
    loading = setTimeout(failed, 15000)
    try {
      release.worker.postMessage('load-update')
    } catch {
      failed()
    }
  }

  function watch(registration) {
    const workers = navigator.serviceWorker
    document.body.append(dialog)
    dialog.onclose = () => {
      clearTimeout(loading)
      loading = null
      pauseChanged()
    }
    workers.addEventListener('message', ({ data, source }) => {
      if (data?.type !== 'release-notes' || data.version === release?.version) return
      if (source !== registration.waiting && source !== workers.controller) return
      release = { worker: source, version: data.version, notes: data.notes }
      bindSettings()
      // Let startup render its first frame before freezing the game.
      requestAnimationFrame(show)
    })
    let controller = workers.controller
    workers.addEventListener('controllerchange', () => {
      const previous = controller
      controller = workers.controller
      if (!controller) return
      if (controller === release?.worker) {
        if (loading && dialog.open) location.reload()
      } else if (previous) {
        // Another tab accepted before we saw the waiting worker. Never
        // reload this tab without its player's agreement.
        controller.postMessage('release-notes')
      }
    })

    function waiting() {
      if (registration.active) registration.waiting?.postMessage('release-notes')
    }
    function installing() {
      const worker = registration.installing
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed') waiting()
      })
    }
    registration.addEventListener('updatefound', installing)
    installing()
    waiting()

    // Navigation already checks for updates. Also cover long flights and
    // installed games returning from the background or offline play.
    function check() {
      if (!document.hidden && navigator.onLine && !registration.installing)
        registration.update().catch(() => {})
    }
    setInterval(check, 5 * 60 * 1000)
    addEventListener('online', check)
    document.addEventListener('visibilitychange', check)
  }

  return { dialog, watch, bindSettings }
}
