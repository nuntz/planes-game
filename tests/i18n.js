import assert from 'node:assert/strict'
import test from 'node:test'
import { fr } from '../src/fr.js'
import { tr, setLanguage, decimal, coins } from '../src/i18n.js'
import { raceTime } from '../src/racing.js'
import { missions, regions } from '../src/world.js'
import { fleet } from '../src/planes.js'
import { valleys } from '../src/watersheds.js'
import { postcards } from '../src/explore.js'
import { times, forecast } from '../src/weather.js'
import { cargoRules, premiums } from '../src/contracts.js'
import { tiers, liveries, ranks } from '../src/deliveries.js'
import { receipt, paintShop } from '../src/courierMenus.js'

test('French regional preferences select French and other languages fall back to English', () => {
  try {
    for (const locale of ['fr', 'fr-FR', 'fr-CA', 'FR-be']) {
      assert.equal(setLanguage(locale), 'fr')
      assert.equal(tr('First Flight'), 'Premier vol')
      assert.equal(tr('Unknown name'), 'Unknown name')
      assert.equal(raceTime(63.047), '1:03,05')
      assert.equal(decimal(5.17, 1), '5,2')
      assert.equal(coins(1), '1 pièce')
      assert.equal(coins(2), '2 pièces')
    }
    for (const locale of ['en', 'de-DE', undefined, 'free']) {
      assert.equal(setLanguage(locale), 'en')
      assert.equal(tr('First Flight'), 'First Flight')
      assert.equal(raceTime(63.047), '1:03.05')
      assert.equal(coins(2), '2 coins')
    }
  } finally {
    setLanguage('en')
  }
})

test('French covers every flight, location, clue, aircraft type, weather and delivery option', () => {
  const messages = [
    ...missions.flatMap((m) => [m.name, m.type, m.description]),
    ...[...regions, ...valleys, ...forecast, ...tiers, ...liveries].map((item) => item.name),
    ...Object.keys(times),
    ...Object.keys(cargoRules),
    ...Object.values(cargoRules),
    ...Object.keys(premiums),
    ...ranks.map((r) => r.name),
    ...postcards.flatMap((card) => [card.name, card.hint]),
    ...fleet.map((plane) => plane.type),
  ]
  for (const message of messages) assert.ok(Object.hasOwn(fr, message), message)
  const fields = (text) => (text.match(/\{\w+\}/g) ?? []).sort()
  for (const [english, french] of Object.entries(fr)) {
    assert.ok(french.trim(), english)
    assert.deepEqual(fields(french), fields(english), english)
  }
})

test('receipt and livery shop use translated names with the original saved IDs', () => {
  const account = {
    completed: 2,
    coins: 120,
    owned: ['factory'],
    equipped: 'factory',
    last: {
      from: 0,
      to: 1,
      total: 100,
      base: 60,
      flying: 20,
      touchdown: 20,
      flown: 6310,
      recoveries: 1,
      stops: 0,
    },
  }
  const before = structuredClone(account)
  try {
    setLanguage('fr')
    const bill = receipt(account)
    assert.match(bill, /Baie d’Azur → Îles du Couchant/)
    assert.match(bill, /6,3 km parcourus/)
    assert.match(bill, /Nouvelles liaisons · Régional/)
    const shop = paintShop({ plane: 0, id: 'lagoon' }, account, () => '')
    assert.match(shop, /Express du lagon/)
    assert.match(shop, /data-buy="lagoon">Acheter pour 45 pièces/)
    assert.deepEqual(account, before)
  } finally {
    setLanguage('en')
  }
  assert.match(receipt(account), /Azure Bay → Sunset Keys/)
})
