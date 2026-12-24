# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primary: casual drop-in players.** They open a link on whatever device is at hand, with a few minutes to spare, and want to be flying within seconds. They may never have played a flying game. They haven't read a guide and may leave at the first confusing moment.

Some of them stay. Returning players resume a saved flight, collect aircraft, chase stars and records, explore, or learn Manual flight. The depth is there for them, but it must never stand between a newcomer and the sky.

## Product Purpose

Azure Air Club is a single-player arcade flying game set across nine islands and archipelagos. It gives anyone the pleasure of flying straight away, then enough world, aircraft and skill to come back for.

It succeeds when a first-time player gets into the air and through the first course without help, and when a returning player finds something they want to do next.

## Positioning

Four claims, all confirmed by the owner:

- **Instant and offline.** No account or download. The first visit opens on the title screen over Azure Bay. The hosted game installs as an app and plays offline, and the build also produces the complete game as a single HTML file.
- **A world worth exploring.** Nine regions with their own landscapes, wildlife, weather, day and night, landmarks and postcards reward wandering as well as racing.
- **Arcade ease, real depth.** Assisted flight is forgiving. Manual flight adds stalls, trim, crosswinds and energy management, and gliders climb on thermals.
- **A fleet to collect.** 67 aircraft, each with its own cockpit, handling and engine sound, are earned by playing.

## Operating Context

- **First visit:** The title screen focuses Start flight. After a skippable view of three jets crossing Azure Bay, the last frame holds behind the tower’s welcome until the pilot takes control. Flight school is offered but optional.
- **Later visits:** the title screen focuses Continue, which resumes the saved flight. The main menu leads to every mode.
- **Interruptions are normal.** Sessions are short. Flights, clock and weather are saved, and quitting to the menu keeps the current flight.
- **Devices:** phones, tablets and computers, in portrait and landscape, in a browser tab, fullscreen or installed.
- **Sharing:** a challenge link carries a friend's time to beat. There is no score server, so it relies on friendly competition.
- **Updates:** a downloaded update pauses the game, shows what's new in the player's language, and offers to load now or later.
- **Playtesting:** `docs/playtesting.md` describes sessions with three to five first-time players.

## Capabilities and Constraints

**Modes and places**

| English | French | Spanish | What it is |
| --- | --- | --- | --- |
| Tour | Tournée | Gira | Nine story chapters, 54 flights in order, each earning a plane |
| Courier | Messagerie | Mensajería | Cargo deliveries for coins and promotions, with a daily contract |
| Challenges | Défis | Desafíos | Finished flights, time attack, Flyby Run and friends' links |
| Flyby Run | Défi de précision | Pasadas | Close passes by oncoming aircraft |
| Flight school | École de pilotage | Escuela de vuelo | Eight optional lessons, from a guided delivery to a solo circuit |
| Free flight | Vol libre | Vuelo libre | Choose the plane, start, time and weather |
| Hangar | Hangar | Hangar | Aircraft, comparisons and paint |
| Pilot | Pilote | Piloto | Logbook, achievements, postcards and replays |
| Postcards | Cartes postales | Postales | 18 discoveries across the regions |
| Assisted / Manual | Assisté / Manuel | Asistido / Manual | The two flight modes |

The catalogues in `src/fr.js` and `src/es.js` are the authority for terms.

**Story.** The Tour follows a cadet through a season at the club. Its 54 flights mix timed courses with navigation, searches, low passes, deliveries, takeoffs, landings and flying with other pilots. Tower and instructor calls appear on screen and can change the objective in flight. Style flights reward precision and smooth flying. Missed figures and loose formations cost marks and never block progress. The later chapters and ending are spoilers. Keep them out of menus, previews and promotion until the player has reached them.

**Technical limits**

- WebGL 2 is required. The stack is Vite, Three.js and plain JavaScript and CSS, with no UI framework.
- The single-file offline build must stay within 2,000,000 bytes and 825,000 bytes gzipped (`tests/budgets.js`). Every font, image and string counts toward it.
- Everything needed to play must work offline. Interface sound, music and effects are synthesised locally.
- The loading screen paints before the game's styles, fonts and WebGL arrive.
- Saves live in the browser profile. Existing planes, records, ghosts and coins must survive every update. Players can export and import a save.
- Every update that prompts a reload needs new release notes in all three languages (see `AGENTS.md`).

## Brand Commitments

- The name **Azure Air Club**, the Azure wordmark (`src/wordmark.svg`) and the red **Firefly** racer (`src/firefly.webp`) are the face of the game.
- The game is at [azureair.club](https://azureair.club/). The earlier address, planes-game.ca, only redirects and recovers old saves.
- Existing copy speaks directly to the player in short, plain sentences and names the exact control or menu.

## Evidence on Hand

- Game captures: `docs/first-flight.jpg`, `docs/azure-bay-sunset.jpg`, `docs/azure-bay-express.jpg` and `docs/fleet.jpg`. The game's own photo mode can produce more.
- `README.md` documents the features and controls in detail.
- The source is available under the Apache License 2.0.
- The repository contains no testimonials, reviews, press, player counts, awards or recorded playtest results. Do not invent any.

## Product Principles

1. **In the air first.** Nothing may delay a newcomer's first flight. Teach through flying, and keep instruction optional.
2. **Depth waits to be found.** Reveal advanced systems when they become useful. A casual player can ignore them without penalty.
3. **Every player gets the whole game.** Keyboard, mouse, controller and touch can each reach and operate every screen. English, French and Spanish ship together with the same content and quality.
4. **The player owns their progress.** No accounts, ads or payments. Progress stays on the device, coins are earned only by playing, and an update never costs a player what they have earned.
5. **The world is the reward.** Flying, scenery and aircraft are why people are here. Everything on screen should help them get back to that.

## Accessibility & Inclusion

- Honour the device's reduced motion setting. It already limits effects such as edge blur, heat shimmer, lens droplets, lightning and weather vibration.
- Prompts match the input in use, and keyboard pitch can be inverted.
- Tower calls can appear on the HUD, so they don't depend on sound.
- **Undecided:** no formal standard, such as a WCAG level, has been chosen. The page currently disables pinch zoom.
