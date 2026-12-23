import { tr } from './i18n.js'

export function stars(count) {
  const label = tr('{count} out of 3 stars', { count })
  const icons = [1, 2, 3].map(i => `<span class="${i <= count ? 'lit' : ''}">★</span>`).join('')
  return `<span class="stars" role="img" aria-label="${label}">${icons}</span>`
}
