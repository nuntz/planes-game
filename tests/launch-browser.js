// Continue like a returning player, then take the controls of a plane held in
// the air. A few input suites control requestAnimationFrame themselves,
// including the first paint, so don't wait for the start prompt.
export async function continueFlight(page) {
  await page.waitForSelector('.title [data-continue]')
  await page.keyboard.press('Enter')
  // On a fresh profile skip to the frozen welcome before taking control.
  if (await page.isVisible('#skip')) await page.keyboard.press('Enter')
  if (await page.isHidden('#overlay')) await page.keyboard.press('Enter')
}

export async function reloadFlight(page) {
  await page.reload()
  await continueFlight(page)
}
