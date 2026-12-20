# Delivery development log

## 1. Flight and progression rules

- Added 72 runway pairs in three distance bands, separate flight and approach bonuses, a coin wallet, paint ownership and an additive migration for the existing save. Used the existing takeoff and touchdown events. Kept the 54 campaign IDs untouched.
- All 143 tests passed with `npm test`, including six new tests. A separate keyboard simulation reached Lavender Cape from Sunset Keys and paid 113 coins.
- Browser verification was pending. The remaining work was to connect the map, destination guidance, receipt and paint controls, then fly the route in Chromium.

## 2. Playable delivery loop

- Connected departure and destination selection to the flight map and pause menu, added guidance and a receipt, and linked a rotating paint preview to the player aircraft and hangar. Documented routes, rewards and controls in the README.
- The production build succeeded with the existing bundle size warning. All 143 tests passed again. Playwright opened the delivery board on a fresh account, accepted Sunset Keys to Lavender Cape, took off and reached 260 m.
- Remaining checks were destination contact, payout, purchase, application and reload in the same browser session, plus regression coverage for rendering isolation and progression across multiple trips.

## 3. First full browser attempt

- Added multi-trip unlock tests and compared the painted aircraft's geometry, hinged panels, factory cache and collision hull. The delivery and surface test files passed.
- The Chromium flight reached the second boost at 260 m. Playwright then reported that the target had closed during the northern crossing, before any receipt or purchase could be verified.
- Next step was to repeat the complete flight with browser lifecycle diagnostics and shorter progress intervals, still starting from a fresh save.

## 4. Touchdown and paint inspection

- All 145 tests passed. The second Chromium session flew 6.03 km without a crash, earned 60 + 30 + 23 coins and bought Lagoon Express for 45. The reloaded save matched the purchased account and the screenshot showed the teal and gold aircraft on the destination runway.
- The browser closed while waiting for the label “Applied” on the swatch button. The text is on a child element. The screenshot also showed that opening the receipt immediately on wheel contact froze the aircraft at 101 km/h.
- Next steps were to target the nested label directly, let the rollout finish before showing the receipt, prevent a delivery from granting a free-flight visit on the ground and repeat the full run.

## 5. Final verification

- Paid the job on contact and let the plane brake to a full stop before showing the receipt. Added a check that the runway visit still requires a separate free-flight pass. The reload assertions now read the nested status labels directly.
- `npm test` passed all 145 tests. `npm run build` succeeded with Vite’s existing 800 kB chunk warning.
- `node check.mjs delivery` passed in Chromium. From a fresh account, keyboard controls took Firefly from Sunset Keys to Lavender Cape. It landed without a crash, stopped at 0 km/h, earned 113 coins and bought and applied Lagoon Express for 45. After reload the aircraft was stationary in the new colors. The hangar showed Applied, and the 390 px board showed one delivery and 68 coins. The campaign records and visited runways were unchanged.
- All requested checks passed. The browser test uses the real physics and controls with a fixed frame clock and selects clear weather during cruise.
