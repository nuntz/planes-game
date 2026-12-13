# PLANES!

A single-player arcade flying game across nine islands and archipelagos. You start in the air over Azure Bay with a racer, a biplane and a twin prop. Collect 64 more aircraft by completing flights, visiting runways and flying close to other planes.

## Play

Play [PLANES! on Cloudflare](https://planes-game.spring-bread-17b4.workers.dev/).

Open **dist/Planes.html** in a WebGL 2 browser. This file contains the entire game and works offline. You can also run the development server with `npm ci` and `npm run dev` using Node 22.12 or newer. Run `npm run build` to regenerate the standalone file and the static website in `dist`.

Press **Enter** or tap the sky to start straight and level. Tap the direction keys gently to line up with a ring. Releasing the keys levels the plane. On touchscreens, drag the stick and use the brake, roll and boost buttons.

On an iPad with a hardware keyboard, tap the sky to focus the game and use WASD or the arrows. Press **P** to pause or resume without an Escape key. Tap the sky again to switch back to touch controls.

| Control | Action |
| --- | --- |
| W / S or up / down | Climb / dive |
| A / D or left / right | Turn |
| Shift | Boost. Release to recharge |
| Space | Brake and tighten turns |
| Q / E | Roll left / right |
| C or drag the sky | Change chase view or look around |
| R | Retry the current leg with a four-second penalty, or restart Flyby Run |
| M / H | Flight map / hangar |
| F | Sound |
| Esc or P | Pause, switch to free flight, or close the current menu |

## Earn more planes

Each of the 54 flights awards a different aircraft on first completion. Pick a region and flight on the map to jump to the starting line. Switching routes replaces the current attempt. The hangar lets you preview locked planes, jump to their unlock flight or switch to any owned plane midair.

- **Circuit** — Cross gold rings in order. The translucent pace plane flies the three-star time.
- **Roundup** — Catch moving planes to expand your formation.
- **Airshow** — Roll as you approach each pink ring.
- **Pursuit** — Boost to catch the lead plane. Stay within 180 m to accumulate formation time. Cruise speed matches the leader while close.
- **Sprint** — Hold boost as you cross each blue ring.
- **Grand tour** — Chain all three ring types together.

In **free flight**, explore without a timer. Track a runway from the map. Fly above the strip below 110 m altitude for its special plane and a permanent runway start on the map. To land, approach along the centerline, hold brake and descend over the first half of the runway. Lift or boost for takeoff. The outer edge of the flying area turns you back.

**Watch for traffic.** Red dots on the radar show planes near your altitude. Wingtip strikes count. After a collision or terrain crash you automatically respawn with three seconds of protection from traffic. Missions keep your progress and add four seconds. The translucent pace plane is a ghost and is safe to cross.

**Unlock Sundog.** Pass within 10 m of another plane and clear it without touching to refill half your boost. Five near misses across any flights unlock a sport jet. Choose **Pause → Flyby Run** to practice against nine oncoming planes. Steer just above or beside them. Starting the run replaces your current flight. After the final pass you enter free flight.

Progress, best times, aircraft, sound settings and your active flight save in local browser storage. Use the same browser profile and address to resume. Clearing site data clears your hangar.

## Verification

Run `npm run deploy` while signed in to the hosting account to rebuild and publish `dist/` to the `planes-game` Worker. Run `node check.mjs live all` to exercise the deployed game in Chromium.

- `npm test` runs deterministic flight simulations using the game's physics and checkpoint logic, including digital and analog control runs, course timing, fleet rewards, landings and recovery.
- `node check.mjs collision` checks Flyby Run, crash recovery and the permanent Sundog unlock in the offline build.
- `node check.mjs keyboard` tests quick taps, held keys, keyboard events without physical key codes and focus after closing menus. Use `node check.mjs ipad keyboard` with Playwright WebKit installed for the iPad profile.
- After `npm run build` and `npx playwright install chromium`, run `node check.mjs all reward` for offline browser checks. These exercise the HUD, map, hangar, flight controls, reload, mobile layout, unlocks and runway launches. The reward check resumes a simulated flight just before the final gate.
