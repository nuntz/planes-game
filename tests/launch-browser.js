// Use the same one-press resume as a returning player. A few input suites
// control requestAnimationFrame themselves, including the first paint.
export async function continueFlight(page) {
  await page.waitForSelector('.title [data-continue]')
  await page.keyboard.press('Enter')
}

export async function reloadFlight(page) {
  await page.reload()
  await continueFlight(page)
}
