import { fr } from './fr.js'
import { es } from './es.js'

const translations = { en: {}, es, fr }
export const languages = Object.keys(translations)
export const languageNames = [['en', 'English'], ['fr', 'Français'], ['es', 'Español']]
export let language = 'en'

export function setLanguage(preference) {
  const code = preference?.split('-')[0].toLowerCase()
  language = languages.includes(code) ? code : 'en'
  return language
}

// Resolve at display time so a language change also affects a flight already in progress.
export function tr(message, values) {
  const catalog = translations[language]
  const text = Object.hasOwn(catalog, message) ? catalog[message] : message
  return values ? text.replace(/\{(\w+)\}/g, (_, key) => values[key]) : text
}

export function decimal(value, digits) {
  const text = value.toFixed(digits)
  return language !== 'en' ? text.replace('.', ',') : text
}

export function coins(count) {
  return tr(count === 1 ? '{count} coin' : '{count} coins', { count })
}
