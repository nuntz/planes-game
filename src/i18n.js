import { fr } from './fr.js'

export let language = 'en'

export function setLanguage(preference) {
  language = /^fr(-|$)/i.test(preference) ? 'fr' : 'en'
  return language
}

// Resolve at display time so a language change also affects a flight already in progress.
export function tr(message, values) {
  const text = language === 'fr' && Object.hasOwn(fr, message) ? fr[message] : message
  return values ? text.replace(/\{(\w+)\}/g, (_, key) => values[key]) : text
}

export function decimal(value, digits) {
  const text = value.toFixed(digits)
  return language === 'fr' ? text.replace('.', ',') : text
}

export function coins(count) {
  return tr(count === 1 ? '{count} coin' : '{count} coins', { count })
}
