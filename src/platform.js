import { $, icon } from './hud.js'
import { tr } from './i18n.js'
import { exportBackup, maxBackupSize, parseBackup, restoreBackup, storageKey } from './backup.js'

export function platform(save, restored, updates) {
  const root = document.documentElement
  const enter = root.requestFullscreen ?? root.webkitRequestFullscreen
  const exit = document.exitFullscreen ?? document.webkitExitFullscreen
  const fullscreen = () => document.fullscreenElement ?? document.webkitFullscreenElement
  const enabled = document.fullscreenEnabled ?? document.webkitFullscreenEnabled
  let prompt
  let installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches
  let offline = location.protocol === 'file:' ? 'Ready to play offline' : ''

  function refresh() {
    if (!$('displayOptions')) {
      if ($('offline')) $('offline').textContent = tr(offline)
      return
    }
    const full = $('fullscreen')
    const active = !!fullscreen()
    full.hidden = !enabled || !enter || !exit
    full.innerHTML = icon(active ? 'shrink' : 'expand') + tr(active ? 'Exit fullscreen' : 'Fullscreen')
    $('install').hidden = !prompt || installed
    $('displayOptions').hidden = full.hidden && $('install').hidden
    const ios = !installed && navigator.standalone === false && !prompt
    $('offline').textContent =
      offline && ios ? tr(offline) + ' · ' + tr('Share → Add to Home Screen') : tr(offline)
  }
  document.addEventListener('fullscreenchange', refresh)
  document.addEventListener('webkitfullscreenchange', refresh)
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    prompt = event
    refresh()
  })
  addEventListener('appinstalled', () => {
    installed = true
    prompt = null
    refresh()
  })
  if (import.meta.env.PROD && document.querySelector('link[rel=manifest]') && 'serviceWorker' in navigator) {
    offline = 'Preparing offline play…'
    navigator.serviceWorker
      .register('./sw.js')
      .then(async (registration) => {
        updates.watch(registration)
        const worker = registration.installing
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'redundant' && !registration.active) unavailable()
        })
        await navigator.serviceWorker.ready
        offline = 'Ready to play offline'
        refresh()
      })
      .catch(unavailable)
  }
  function unavailable() {
    offline = 'Offline play unavailable'
    refresh()
  }

  // The pause menu is rebuilt on every section or language change.
  return function bindSettings(autoHigh) {
    refresh()
    if (!$('displayOptions')) return
    updates.bindSettings()
    document.querySelector('[data-quality=auto]').textContent =
      tr('Auto') + ' · ' + tr(autoHigh ? 'High' : 'Light')
    const status = $('backupStatus')
    $('fullscreen').onclick = async () => {
      try {
        if (fullscreen()) await exit.call(document)
        else await enter.call(root)
      } catch {
        status.textContent = tr('Fullscreen unavailable')
      }
    }
    $('install').onclick = async () => {
      const event = prompt
      prompt = null
      refresh()
      try {
        await event.prompt()
      } catch {
        status.textContent = tr('Use the browser menu to install Azure Air Club.')
      }
    }
    $('exportSave').onclick = () => {
      try {
        const blob = new Blob([exportBackup(save)], { type: 'application/json' })
        const link = document.createElement('a')
        link.download = 'AzureAirClub-' + new Date().toISOString().slice(0, 10) + '.json'
        link.href = URL.createObjectURL(blob)
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 30000)
        status.textContent = tr('Keep the downloaded file somewhere safe.')
      } catch {
        status.textContent = tr('Could not export progress.')
      }
    }
    const input = $('backupFile')
    const recover = $('recoverSave')
    recover.hidden = location.origin !== 'https://azureair.club'
    recover.onclick = () => {
      const origin = 'https://planes-game.ca'
      const popup = window.open(origin + '/recover', '_blank', 'popup')
      const failed = () => {
        removeEventListener('message', receive)
        recover.disabled = false
        status.textContent = tr('Could not read the old save. Go online and allow pop-ups.')
      }
      if (!popup) return failed()
      recover.disabled = true
      const timeout = setTimeout(failed, 15000)
      addEventListener('message', receive)
      function receive(event) {
        if (event.origin !== origin || event.source !== popup) return
        clearTimeout(timeout)
        if (!Array.isArray(event.data)) return failed()
        removeEventListener('message', receive)
        recover.disabled = false
        const entries = new Map(event.data)
        const old = entries.get(storageKey)
        if (!old) {
          status.textContent = tr('No save found for planes-game.ca in this browser.')
          return
        }
        restore(() => exportBackup(JSON.parse(old), { getItem: (key) => entries.get(key) }))
      }
    }
    $('importSave').onclick = () => input.click()
    input.onchange = () => {
      const file = input.files[0]
      input.value = ''
      if (!file) return
      restore(() => {
        if (file.size > maxBackupSize) throw new Error()
        return file.text()
      })
    }
    async function restore(read) {
      let backup
      try {
        backup = parseBackup(await read())
      } catch {
        status.textContent = tr('Invalid backup. Your progress is unchanged.')
        return
      }
      if (
        !input.isConnected ||
        !confirm(
          tr(
            'Replace progress, settings and replays with this backup and reload? Export first to keep your current progress.',
          ),
        )
      )
        return
      try {
        restoreBackup(backup, localStorage)
      } catch {
        status.textContent = tr('Could not restore progress. Check browser storage space.')
        return
      }
      restored()
    }
  }
}
