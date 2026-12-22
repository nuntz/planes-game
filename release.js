import { languages } from './src/i18n.js'

// Read only the JSON embedded by build.js. Never execute downloaded code.
export function releaseNotes(worker) {
  const match = /^const notes = (.+)$/m.exec(worker)
  if (!match) throw new Error('Cannot find release notes in the service worker')
  const notes = JSON.parse(match[1])
  for (const language of languages) {
    const lines = notes?.[language]
    if (!Array.isArray(lines) || !lines.length || !lines.every((line) => typeof line === 'string' && line.trim()))
      throw new Error('Missing release notes for ' + language)
  }
  return notes
}

// A byte-identical worker won't trigger the reload dialog. Any other
// release needs new information even for players who changed languages.
export function checkRelease(live, candidate) {
  const previous = releaseNotes(live)
  if (live === candidate) return
  const next = releaseNotes(candidate)
  const normalize = (line) => line.trim().replace(/\s+/g, ' ').toLowerCase()
  const stale = languages.filter((language) => {
    const shown = previous[language].map(normalize)
    return next[language].every((line) => shown.includes(normalize(line)))
  })
  if (stale.length) {
    throw new Error(
      `Update src/release-notes.json for ${stale.join(', ')} before deploying. Describe what changed since the live release.`,
    )
  }
}
