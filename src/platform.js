import { $, icon } from './hud.js'
import { tr } from './i18n.js'
import { exportBackup, maxBackupSize, parseBackup, restoreBackup } from './backup.js'

export function platform(save, restored, updates) {
  const root = document.documentElement
  const enter = root.requestFullscreen ?? root.webkitRequestFullscreen
  const exit = document.exitFullscreen ?? document.webkitExitFullscreen
  const fullscreen = () => document.fullscreenElement ?? document.webkitFullscreenElement
  const enabled = document.fullscreenEnabled ?? document.webkitFullscreenEnabled
  let prompt
  let installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches
  let offline = ''

  function refresh() {
    if (!$('displayOptions')) return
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
        status.textContent = tr('Use the browser menu to install Planes!')
      }
    }
    $('exportSave').onclick = () => {
      try {
        const blob = new Blob([exportBackup(save)], { type: 'application/json' })
        const link = document.createElement('a')
        link.download = 'Planes-' + new Date().toISOString().slice(0, 10) + '.json'
        link.href = URL.createObjectURL(blob)
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 30000)
        status.textContent = tr('Keep the downloaded file somewhere safe.')
      } catch {
        status.textContent = tr('Could not export progress.')
      }
    }
    const input = $('backupFile')
    $('importSave').onclick = () => input.click()
    input.onchange = async () => {
      const file = input.files[0]
      input.value = ''
      if (!file) return
      let backup
      try {
        if (file.size > maxBackupSize) throw new Error()
        backup = parseBackup(await file.text())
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
