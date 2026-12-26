# Azure Air Club

A single-player arcade flying game across nine islands and archipelagos. You start in the air over Azure Bay with a racer, a biplane and a twin prop. Collect 64 more aircraft by completing flights, visiting runways and flying close to other planes.

![A red racer approaching the first gold ring over Azure Bay in the First Flight mission](docs/first-flight.jpg)

## Play

Play [Azure Air Club](https://azureair.club/).

If you played on planes-game.ca, open the new site in the same browser and choose **Pause → Settings → Import from planes-game.ca**. Allow the pop-up, then confirm to replace your current progress, settings and replays. The original save stays on your device. If you installed the old game, install Azure Air Club from the new site for offline play.

To run it locally, use Node 22.12 or newer. Run `npm ci`, then `npm run dev` for the development server. `npm run build` creates the static website in `dist`, along with `dist/AzureAirClub.html`, a single file that contains the entire game and works offline in any WebGL 2 browser.

On your first visit, choose **Start flight** on the title screen. After three jets cross Azure Bay, your plane waits while you read the tower’s welcome. Click, tap, press **Enter** or press **A / ×** on a controller to start flying.

### Title screen and main menu

On later visits, **Continue** is focused first on the title screen. Press **Enter**, **Space** or **A / ×** to return to your saved flight. The plane waits in the air until you take the controls. Press any other letter, number or arrow key, or another controller button, to open the **Main menu**. Use **Tab** to move between the actions and the three languages, or click or tap one directly. A challenge link opens its briefing first.

Use **↑ / ↓**, the D-pad or the left stick to preview a row. Press **Enter** or **A / ×** to choose it. With a mouse, point to preview and click to choose. On touchscreens, tap a row to open it. **Esc**, **B / ○** or the browser’s **Back** button returns to the main menu from a mode screen and to the title from the main menu. From the title, **Back** leaves the game.

**Tour** opens the current chapter of the club’s story, with **Resume flight** first if you’re partway through its next flight. Starting a different flight replaces the saved one, and each mode warns you first. **Courier** opens deliveries and marks a new daily contract. **Challenges** offers time attack, Flyby Run, Thermal climb and challenge links. Choose **Flight school** for eight optional lessons or **Free flight** to choose a region, plane and sky. Below the divider, choose **Hangar** to browse planes and liveries, **Pilot** for the logbook, postcards and replays, or **Settings** for preferences and backups. Settings also remains available during a flight.

### Install, offline play and fullscreen

Open the hosted game online and look for **Ready to play offline** in **Pause → Settings**. Once the game is cached, reopen the same address or launch the installed app without a connection. For a local install test, run `npm run build` and `npm run preview` and open the localhost address.

When an update finishes downloading, the game pauses to show what’s new in your chosen language. Choose **Load update** to save your flight and reload, or **Later** to keep playing. You can return to **Pause → Settings → Update available**. Closing every copy of the game also lets the downloaded version take over on the next launch. The standalone `AzureAirClub.html` file stays offline and doesn’t check for updates.

Choose **Install app** when offered, or use your browser’s install menu. On iPhone or iPad, use **Share → Add to Home Screen**. In browsers that support fullscreen, **Pause → Settings → Fullscreen** expands the game and its controls. Return there to exit fullscreen.

### Flight school

Choose **Flight school** on the main menu or press **L** under First Flight. Pick any lesson, then choose the gold button to fly. The main menu opens the first unfinished lesson. All eight use Firefly in Assisted mode, with prompts for your keyboard, mouse, controller or touch stick.

| Lesson | What you fly |
| --- | --- |
| Takeoff & landing | Deliver peaches from Sunset Keys to Lavender Cape. Hold to climb, release to level out, descend and brake. The instructor keeps you lined up and pauses the clock while waiting for you. The crossing runs at 2.5× speed. |
| Bank & turn | Weave through four rings over Azure Bay. Release just before you line up. Your wings keep turning as they level out. |
| Climb & dive | Follow the rings up and down over Palm Atoll. Try to level out early enough to hit the center. |
| Boost & roll | Boost through blue rings and roll through pink ones. The instructor waits for your inputs on the first pair. Time the second pair yourself. |
| Air show | Roll, loop, reverse course with an Immelmann and roll again above Emerald Reach. |
| Stall recovery | Feel the wings shudder above Copper Canyon. Release the climb control, build speed and ease the nose back up. |
| Short final | Start just over a kilometre from Lavender Cape. Fly the descent, brake and level out to land. |
| Solo circuit | Combine turns, altitude changes, boost and a roll in one sunset run. Once you steer, the instructor lets you fly without pausing. |

Miss a ring and you get another approach with the earlier rings intact. After the flight, each white dot marks where you crossed a ring. Mint circles show Perfect passes. Try **Instant replay** to watch your inputs take effect. Your best Perfect count stays on each lesson. Finish all eight to earn your wings in **Pilot → Logbook**.

Choose **Continue** to resume a lesson or **Pause → Leave lesson** to return to your previous flight. Starting another lesson replaces the school checkpoint. Your regular flight, solo records, stars and streaks stay intact. If the guided delivery is your first delivery, it earns coins and counts toward Island courier. Further attempts are unpaid practice.

### Pause menu

Press **P** or **Esc**, tap **Pause**, or press **Menu** on a controller. Resume, retry a leg, restart, switch cameras or open photo mode. Choose **Weather** for time and skies, **Controls** for device guides and tuning, and **Settings** for language, graphics, sound, music and the race ghost.

**Quit to main menu** saves the current flight. Choose **Continue** to pick it up again. Starting a different flight replaces the current attempt. You can still open the Tour, hangar and postcards in flight with **M**, **H** and **J**.

Use the arrow keys or D-pad to move and **Enter** or **A** to select. **Esc** or **B** takes you back to Pause from another section. **P** or **Menu** resumes directly.

### Pilot logbook

**Main menu → Pilot** shows solo air time, distance over the ground, touchdowns and regions flown over. It counts missions, free flight, both score attacks and solo deliveries. Taxiing, guided practice, replays and jumps back to a checkpoint add no distance. Existing saves start with the regions proven by runway unlocks. Earlier flight hours and distances are unknown.

Seven achievements track long-term progress. For **Night shift**, land on all nine runways at night. Look for a moon beside each completed runway. For **Steady hands**, deliver fragile cargo in a squall without crashing or damaging it. Collect all 67 planes and 18 postcards to unlock the closing credits. Replay them from your logbook as often as you like.

### Language / Langue / Idioma

Azure Air Club follows your browser’s preferred language for English, French and Spanish. Other languages default to English. Switch at any time under **Pause → Settings → Language**. Your choice is saved on this device, including when playing offline.

Pour jouer en français, ouvrez **Pause → Settings → Language** et choisissez **Français**. Sur un clavier AZERTY, utilisez **ZQSD** ou les flèches pour piloter, **A** et **E** pour les tonneaux et la **virgule** pour la carte.

Para jugar en español, abre **Pause → Settings → Language** y selecciona **Español**.

### Graphics

Open **Pause → Settings → Graphics** to change the rendering quality. **Auto** starts on **Light** for touchscreens and **High** for other devices. After two seconds below 38 fps, Auto switches off sun shafts, heat shimmer and lens droplets. After four seconds below 38 fps it drops to Light. It tries restoring detail after at least ten seconds at 55 fps or more. Repeated attempts take longer to prevent frequent switching. Menus, photo mode, replays and hidden tabs don’t count. Settings shows the current Auto level. Select **Light** or **High** to keep that level fixed. **Light** lowers the resolution of the scene and clouds, simplifies terrain detail and shadows, and skips bloom. On **High**, low passes reveal detailed shadows from trees, buildings and moving vehicles. Those shadows fade into the wider landscape shadows as you climb. Both modes keep soft shadows under cars, livestock and boats, along with smooth terrain, wind in the trees and height-based haze. The game remembers your choice on this device.

Boosts and fast low passes blur the edges of the view on **High** and **Auto · High**. The centre, HUD and cockpit view stay sharp. Switch it off under **Pause → Settings → Edge blur**. Your device’s reduced motion setting disables edge blur, shutter blur, heat shimmer, lens droplets and the jet vapour cone.

### Mouse and controller

Hold the **left mouse button** anywhere in the sky to set the center of a virtual stick. Move a little for a course correction or farther for a tight turn. Release to center the stick. Hold the **right button** to boost or the **middle button** to brake while steering. Scroll up to roll left or down to roll right. Hold **Alt** and scroll up for a loop or down for an Immelmann. Hold **Alt** and drag to look around.

For a controller with a standard browser mapping, press a button to connect. The left stick steers and the right stick looks around. Squeeze the triggers partway for finer speed control. In Manual, release both triggers for cruise power. Disconnecting the active controller pauses the flight.

| Controller | Action |
| --- | --- |
| RT / R2 and LT / L2 | Boost and brake. In Manual, increase or reduce engine power |
| LB / L1 and RB / R1 | Roll left and right |
| L3 / R3 | Loop / Immelmann |
| A / × and B / ○ | Fly or select, and go back in menus |
| X / □ and Y / △ | Retry and change camera |
| D-pad left, right, up | Tour, hangar, postcards |
| D-pad down | Raise or lower floatplane wheels in Manual mode |
| Menu / Start | Pause or resume |

Navigate menus with the D-pad or left stick. In **Pause → Controls → Controller**, use the D-pad so you can test the stick in the live preview. Adjust the dead zone to eliminate drift, choose a response curve and toggle vibration on supported devices. Mouse and controller pitch are saved separately. The mouse tab also lets you adjust sensitivity, switch to **Toggle** (click to set the center and click again to release) or restore drag-to-look with **Look only**.

### Keyboard and touch

Tap **WASD** or the **arrow keys** for small corrections. Hold a key to build up to a steep climb, dive or tight turn in about half a second. Release to center the stick. On touchscreens, drag the stick and use the brake, roll and boost buttons.

[See all 67 planes side by side](docs/fleet.jpg). Drag a plane in the **Hangar** to see its shape from another angle. Try Kite’s forward-swept wings, Comet’s high tail and Sundog’s little forewings.

Compare cruise, top speed, stall speed, climb and roll time in the **Hangar**. A biplane can bank quickly and take a tight inside line. An airliner needs more room to turn and more speed on final. Brake before the bend and use boost on the way out. Hard turns bleed speed. In Pursuit, tuck in behind the leader to reduce drag and watch for **Drafting**.

Climbing costs airspeed and diving builds it. Carry speed from a dive into your next climb, or save boost for a steep ridge.

**Manual flight.** Choose **Pause → Settings → Flight mode → Manual**. With neither speed control held, the engine supplies cruise power. Hold Brake for approach power or Boost for extra thrust. Use the same buttons on mouse and touch. The engine takes time to overcome drag. A fast dive or a hard pull changes how long you need to get back to cruise.

Start turns earlier than in Assisted. The nose drops as you bank. Pull back gently to hold height and watch the airspeed fall as the wings work harder. The turn rate in radians per second is `1.8 × 9.81 × tan(bank) / airspeed`, with speed in m/s. The 1.8 multiplier keeps tight island courses within reach. At 62 m/s and 58° of bank, allow about 135 m for the turn radius.

**Stalls.** In Manual, the slower you fly, the higher you need to hold the nose to stay level. Use the flight path marker to see where you’re going. If you keep the nose on the horizon as you slow down, you’ll sink.

In either mode you can stall above the speed shown in the Hangar. That figure assumes level flight with no cargo. A steep bank, a sharp pull-up or a heavy load asks more of the wings. Watch for **Stall risk**, a shudder in the wings and a light vibration on supported controllers. Ease off the climb and roll out of the turn. If the plane stalls, let the nose drop and release the brakes. Give it room to regain speed before pulling up gently.

**Gliders** fly in **Free flight** and **Challenges → Thermal climb**. Use **Boost** to start the runway launch in either flight mode. In Manual, pull up at the rotation cue. Once airborne, the glider has no thrust. In Manual, raise the nose slightly to hold 32 m/s (115 km/h) in still air. At that speed, sink rises from 0.9 m/s with wings level to about 2.4 m/s at full bank. In Assisted, the stick returns you to a steady glide. Slow down to climb and speed up to cover ground.

**Finding lift** is easiest in Clear over sunlit land. Try Copper Canyon or the dunes of Sunset Keys in the early afternoon. Look for dark birds wheeling above the terrain and pale wisps curling up towards a cumulus cloud. Steer into the wisps at your altitude. They trace the strongest lift and keep rising above the birds. Both clues fade when the lift weakens, even if the cloud still looks the same. Expect little lift over water or snow, under heavy cloud cover or in Mist. Thermals fade towards dusk and stop at night. Slopes facing into the wind still give lift. Expect rough air on the far side of a ridge.

**Centring a thermal** gets easier if you listen to the glider’s audio variometer. In Free flight and Thermal climb, the beeps get higher and faster as the mint vertical speed readout rises. The sound falls quiet near zero. A steady low tone warns of strong sink, which can mean you’re just outside the core. Try a wide circle first and shift it towards the fastest beeps. In wind, look upwind of the birds when you’re below them and move closer to the cloud as you climb. Stronger winds narrow the core and roughen its edges. The sound is on by default. Turn it off under **Settings → Audio variometer**.

**Aerobatics** work in any aircraft. Enter near cruise speed with room overhead. A loop returns you to your original heading. An Immelmann climbs through half a loop and rolls upright on the opposite heading. Both count at pink rings. On touchscreens, hold Boost and tap Roll for a loop. In an airborne glider, tap Loop instead. Hold Brake and tap Roll for an Immelmann.

Watch the trailing edges as you fly. Bank right and the right aileron rises, the left drops and the rudder swings right. Pull up to raise the elevators, or brake to lower both flaps. On the Delta and Flying Wing, the outer wing panels combine pitch and roll as elevons.

For aircraft-style pitch, open **Pause → Controls → Keyboard → Keyboard pitch** and select **S or ↓ to climb**. Pull back with **S** or **↓** to climb or take off, and push forward with **W** or **↑** to dive. The game remembers your choice on this device. The touch stick keeps its usual direction.

On an iPad with a hardware keyboard, tap the sky to focus the game and use WASD or the arrows. Press **P** to pause or resume without an Escape key. Tap the sky again to switch back to touch controls.

| Control | Action |
| --- | --- |
| W / S or ↑ / ↓ | Climb / dive by default, reversed with inverted pitch |
| A / D or left / right | Turn |
| Shift | Boost. Release to recharge and return to cruise power |
| Space | Brake. In Manual, reduce engine power for approach |
| Q / E | Roll left / right |
| K / U | Loop / Immelmann |
| G | Raise or lower floatplane wheels in Manual mode |
| C | Cycle Chase, Wide, Overhead and Cockpit |
| V | Freeze the flight and open photo mode |
| I | Watch the last minute of flight |
| Alt + mouse drag or swipe the sky on touchscreens | Look around |
| R | Retry the current leg with a four-second penalty, restart either score attack or race again from results |
| Shift + R | Restart a mission from the first checkpoint with a fresh clock |
| M / H | Tour / hangar |
| J | Open or close Postcards during missions and free flight |
| F | Mute or restore all sound, including music |
| Esc / P | Pause or resume. Esc also goes back within Pause |

## Cameras, photos and replays

Press **C**, use **Y / △** on a controller or choose **Pause → Camera** to change views. **Cockpit** follows the aircraft through a full roll. Use the right stick, Alt-drag or swipe to look out a side window or down at the controls.

The **flight path marker** is a small mint circle with wings. It shows your current direction of travel over the ground, including wind drift, climb and sink. In a crosswind it can sit to one side of the nose. It appears in free flight and deliveries, and when you turn away from a mission target to land. It gives you a reference on approach without predicting where you’ll touch down. Hide it under **Pause → Settings → Flight path marker**.

Each of the 67 aircraft has its own cockpit. The windscreen and panel follow the airframe, and the trim matches your current paint. Try Sunbeam’s brass gauges on walnut, Firefly’s carbon dash or Gull’s glass flight deck. Every panel shows speed, attitude, altitude and heading. On navigation screens, the top points along your heading, each ring adds 2 km and the small rectangles mark runways.

Press **V** or choose **Pause → Photo mode** to freeze the world. Drag to orbit the plane. Scroll or pinch to move closer. Choose **Free** to detach at the current angle, then fly the camera down a valley or ahead of the plane.

| Camera control | Keyboard and mouse | Touch | Controller |
| --- | --- | --- | --- |
| Look around | Drag or arrow keys | Drag | Right stick |
| Move in Free | WASD, hold Shift for speed | Left stick | Left stick |
| Descend / ascend | Q / E | − / + | LB / RB |
| Zoom | Wheel or − / = | Pinch | Triggers |
| Hide or restore controls | H or click the clear view | Eye or tap the clear view | X / □ |
| Return to the flight or previous menu | Esc | Close | B / ○ |

Open **Lens** for field of view, tilt, exposure and temporary lighting. Tap the active time of day again to restore the original sky. Turn off **Show aircraft** for an unobstructed landscape. Use **G** for a thirds grid and **R** to reset the camera. **Save PNG** captures the scene without menus, flight instruments from the HUD or grid. It keeps the screen’s aspect ratio and uses a larger render buffer on smaller screens. Lighting changes stay in the viewer.

Photo mode has two extra **Lens** sliders. Raise **Depth of field** to soften the background while keeping the aircraft sharp in Orbit. In Free or Cockpit view, or with the aircraft hidden, aim the centre of the frame at the subject. For a miniature village, look down from above and raise **Tilt-shift** to blur the top and bottom of the frame. Both sliders start at **Off** and reset with **R**.

Use **Lens → Shutter** in photo mode or a replay to streak the scenery while tracking the aircraft. Start at **1/60 s** for a low pass or try **1/15 s** for longer trails. **Off** freezes the scene and is the default. The preview blends fewer frames during playback than when paused. **Save PNG** takes more samples and may take a few seconds. **R** resets the shutter along with the camera.

### Watch a flight

Press **I** or choose **Main menu → Pilot → Replays → Instant replay** for up to 60 seconds of the latest flight, including free flight, takeoffs and landings. This recording stays in memory and clears on reload. After a ring course, choose **Watch replay** to see the run you just finished. Find saved personal bests under **Replays** or select **Watch best run** in **Challenges**.

Drag the timeline to pause and seek. Press **Space** to play or pause and **,** or **.** to step by 1/30 second. Cycle the speed from ¼× to 4× or loop a run. **Fly-by** pans from a new vantage point every four seconds. All the photo controls work during playback, including **Save PNG**. On ring courses you can hide the rings under **Lens**.

Instant replays include the flight’s sky and paint. Rewind the opening seconds of First Flight to watch three jets climb over Azure Bay. In fair weather they trail coloured smoke by day and ribbons of light at night. Flyby Run also shows the nine oncoming planes so you can check a close pass in slow motion. Other traffic stays hidden. Saved ghosts contain the path, attitude and aircraft type, so the viewer estimates speed, uses the current sky and livery, and skips penalty time at respawns. Watching a flight never advances the live clock or awards progress.

## Low passes

Try the **Overhead** camera west of the Azure Bay runway. Fly within 85 m of the meadow and watch the sheep break away from your path. Circle back to see them walk home. Look for horses in Lavender Cape and deer in Alpine Peaks.

On clear days, look for gulls along every island’s coast, even around the offshore lighthouse islets. Fly through a flock to see it split around your wings. Eagles in Alpine Peaks and condors over Copper Narrows bank away as you approach.

In Sunset Keys, follow the flamingos across the lagoon, then fly northwest to see camels on the bank. Watch for scarlet macaws above Parrot Bend in Emerald Reach and puffins west of Cloudmill Falls in Mist Isles. Instant replay captures the reactions, so you can watch from the ground with the free camera.

In Polar Sound, fly south through the ice arch at Penguin Passage. Look for two orcas and a calf surfacing in the channel ahead.

## Sound

Take Firefly into a climb, then ease into a dive. Listen for the engine note to drop as you lose airspeed and rise again as the propeller spins faster. Try the same manoeuvre in Cyclone with **Assisted** flight. The jet spools up to hold speed in the climb and eases off in the dive. In **Manual**, the turbine holds a steady note at constant throttle.

Try **Boost** in four biplanes. Rocket’s inline engine revs up smoothly. Sunbeam’s exposed radial crackles between beats, while Wren’s cowling muffles the exhaust. Typhoon’s rotary gets louder with little change in pitch. In a jet, listen for the turbine winding up and down after you press and release **Boost**.

Try a low pass in the glider with headphones. Follow the surf past the gulls in Azure Bay, listen for village bells and rigging at the quays, or follow the roar up a waterfall. Train wheels slow as you reach a station. Listen for steam whistles, diesel horns and the low call of the Scarlet Gull. Passing aircraft change pitch as they approach and recede. Turn the camera to hear which side they’re on.

Skim past a fishing boat or a group of sailboats below 100 m for a two-blast reply. On approach to any airfield, line up below 185 m to hear the tower call runway 36 from the south or runway 18 from the north. The call uses your selected language. The HUD can show it even with sound off.

Showers tap against the canopy. In a squall, listen for thunder about four seconds after a flash.

The menus play *Full Boost*, an 80s arcade tune written for the game. It plays through the opening and the tower’s welcome, then fades into the engine sound when you start flying. In the menus the music rests for a couple of minutes before it repeats. Leave for a flight and it picks up at the same bar when you return. There is no background music in the air. The last bars mark a new postcard or plane, and a longer version of the same ending closes each finished flight.

Choose **Pause → Settings → Music → Off** for chimes instead. All audio works offline. The game synthesises the effects and music locally and includes short English, French and Spanish radio clips generated with eSpeak NG.

## Time and weather

An in-game day takes 16 minutes of flight. Watch for stars, lit windows, aircraft navigation lights and glowing runway edges after sunset. Fly low along the beach to see turquoise bioluminescence where the waves break. The clock and weather carry across flights and reloads. Pausing freezes both.

At dusk, look for the red-and-white lighthouse on the east shore of Azure Bay and its twins on two rocky islets to the northwest and northeast. Each beam sweeps the water every 15 seconds. Mist makes the shaft brighter up close and shortens its reach. Watch for pairs of white wing lights as aircraft take off and land. Your own lights follow the wings through a bank or flare and illuminate the runway or water ahead.

Tap the time in the top right or choose **Pause → Weather** to jump to dawn, day, sunset or night. You can also choose clear skies, a breeze, showers, mist or a squall. The cycles continue from your selection outside delivery contracts. The forecast repeats every 21 minutes 36 seconds. **Showers**, **Mist** and **Squall** each arrive once per cycle. Clear skies and breezes fill five sixths of the cycle, with 4 minutes 48 seconds to 7 minutes 12 seconds of fair flying between fronts. Changes blend in over 16 seconds.

When you start a new route, **Bay Patrol** and **Trade Winds** introduce Breeze, **Canopy Run** starts in Showers and **Coral Circuit** starts in a Squall. You can change the weather before the first gate or during the flight. Restarting the same route keeps your choice.

The wind arrow shows where the air is pushing you relative to your heading. Each front holds a fairly steady direction, with small swings in gusts. Wind strengthens as you climb. At 10 m above the ground you still feel about half its strength, so keep aiming a little into the wind all the way down. **Clear** gives you calm practice. **Crosswind** contracts keep the wind blowing across the runway.

A head-on gust can lift the nose. When it dies away, the wing can stall if you’re flying too slowly. Keep some extra speed on a gusty approach and use small corrections. Gliders react more than jets. Expect bumps inside clouds and around the edges of thermals. In **Showers**, use small corrections to ride out the gusts. A glider can still climb in a weak, narrow thermal. Look upwind of the cloud over sunlit land.

Watch for dark shafts of rain under **Squall** clouds. Fly around them or cross one for a sudden drop, rain on the glass and a surge of wind noise. Thunder follows each flash after the sound has travelled from the bolt. In **Assisted**, one crossing can pull you down at most 32 m, less near the ground. You can still dive or stall, and rising terrain can still get in the way. **Manual** has no drop limit.

In both modes, gusts rock the plane without adding camera shake. The outside views keep the horizon steadier as the nose rises and dips. The cockpit follows the plane’s full pitch and roll. You can hear gusts and feel stronger turbulence as occasional light pulses on supported controllers. Your device’s reduced motion setting switches off weather vibration. Flyby Run keeps its lighter wind and skips cloud turbulence and downdraughts.

Take off and land into the wind for a shorter ground roll. A tailwind takes more pavement, and wet runways need extra braking room even after the rain stops. In **Manual**, aim into the crosswind until the flight path marker tracks along the strip. Drifting sideways at touchdown can bounce you back into the air and cost **Fragile** cargo smoothness. In **Assisted**, watch the nose turn into the wind on takeoff and final approach. It straightens in the flare. The tyres chirp and a wing dips as you touch down. The rollout takes a little longer where there’s room, with no bounce or extra cargo damage.

You can fly through the clouds. Watch the wisps race past your wings as visibility drops inside a bank. When rain rolls in, the clouds spread out and their bases drop. Lightning in squalls respects the reduced motion setting on your device.

On **High**, look toward the low sun at dawn or sunset to see shafts of light between clouds and ridges. At midday, look for heat shimmer over Copper Canyon and dry runways. Hot air also ripples above the caldera and behind jet engines. Rain, waterfall spray and low passes over waves leave beads of water on the lens for a few seconds.

Try a night approach after showers to see the runway lights reflected on wet tarmac. Over Polar Sound and high in Alpine Peaks, precipitation turns to snow. Choose **Breeze** to see spindrift on the ridges or sand blowing off dune crests in Sunset Keys. At dusk, watch for fireflies over the meadows and around the oasis. On clear nights, look up for shooting stars.

Above 490 m, jets and island traffic leave white trails that drift with the wind. Hold full boost in a jet to see a brief vapour cone, especially in humid air. Take a propeller plane low over the sea to see the wash behind you. With the sun at your back, look for a small rainbow in the mist below a waterfall.

For a pilot’s **glory**, choose **Day** and **Clear**. Climb above a cloud with the sun behind you and look down toward your plane’s shadow. A faint ring of rainbow colors can appear on the cloud.

Watch the windsocks, clouds and whitecaps for changes in the wind. The turbines around Azure Bay and the sails at Cloudmill Falls turn faster as the wind picks up. In a crosswind, island traffic points slightly into the wind to stay on course.

## Sights from the air

The new scenery appears in missions and free flight. On **First Flight**, look to the right of the first gold ring for the chalk arch. To fly through it, switch to free flight, line up with the opening north of the lighthouse and aim for about 60 m above the water.

For a sunset pass, choose **Sunset** and **Clear** from the weather menu. Head north over Azure Bay with the pier to your left. Watch the wheel and the chalk arch ripple across the water, then bank toward the beach to see sunlight moving over the sand beneath the shallows.

Climb to about 650 m on the east side of the bay and turn just west of north to see the low golden sun between the clouds. Switch to **Night** and turn a little east of north to pick out the moon’s dark plains and blue shadow. From lower down, follow its silver reflection across the water.

![A red racer flying toward the setting sun between pink cloud towers over Azure Bay](docs/azure-bay-sunset.jpg)

Follow the lane behind Azure Bay’s hangars to the ticket booths at Carousel Pier. Look for strings of flags above the village streets. In Palm Atoll, follow the sandy cart track from the striped ferry landing to a timber jetty shared by six thatched bungalows. At night, chalet windows mark the shore of the Alpine Peaks lake.

| Region | What to look for |
| --- | --- |
| Azure Bay | Gulls circling the chalk arch, sea stacks and golden wildflowers along the coast |
| Sunset Keys | A palm-fringed oasis between the dune ridges on the western islands |
| Emerald Reach | Hanging vines on the limestone towers of the northern strait |
| Palm Atoll | Two narrow sand cays and coral gardens around the blue hole northwest of Turtle Lagoon |
| Copper Canyon | Clusters of caprock spires on either side of the northern mesa |
| Mist Isles | Twin cascades spilling over mossy basalt columns west of Cloudmill Falls |
| Polar Sound | Jagged blue ice northwest of Penguin Passage. Choose a clear night to see the aurora. |
| Alpine Peaks | A ring of snowy peaks and lakeside spruce groves west of Highwind Castle |
| Lavender Cape | Terracotta roofs and stone courtyards among the lavender and wheat fields |

### Low flying routes

Open the map in **Free flight** to find the river sources and the volcanic caldera. The altimeter reads metres **above sea level**.

- **Copper Narrows** runs east through the mesas north of Copper Canyon airfield. Start at the lake and follow the bend to the right. Level off at about **175 m** to fly through the sandstone tunnel, then turn left with the river. The roof is solid.
- **Glass Fjord** opens on the west coast of Mist Isles. Fly east between the cliffs, then climb before the waterfall at the head of the fjord. For an icy version, enter **Blue Ice Sound** from the north of Polar Sound.
- **Bridal Veil** descends west from the ridge northeast of Azure Bay. Follow both falls to the bay, or fly north from **Kingfisher River** in Emerald Reach toward the sandbars. In Alpine Peaks, follow **Mirror Tarn** over the dam and down to the north coast.
- **Caldera** rises between Azure Bay and Palm Atoll. At dusk, follow the glowing lava channels up to the rim. Look for vents on the northeast side of the lake and down the flanks. Approach from the south through the low notch at about **700 m**. Climb above **850 m** before crossing the high rim.

On sea crossings, look for the trawlers and diving dolphins near the red and green buoys. Follow the road down to Sunset Harbour to watch the crane unload a fishing boat, or head west to the oasis to see the flamingos.

## Landmarks and chance encounters

Each of the nine regions has a landmark, and nine kinds of chance encounters can appear during **missions and free flight**. Fly within 300 m to earn an illustrated postcard. Open **Main menu → Pilot → Postcards** or press **J** to see your album and clues.

Look for kites, hot-air balloons and a circling airship over the villages. After dark, watch for lanterns and fireworks rising above the rooftops. Fly through daytime showers for a chance to see a double rainbow.

During missions, the radar and guidance stay focused on your route. Discoveries leave your boost unchanged. On **First Flight**, look left as you approach the third gold ring. Flying the course takes you close enough to collect Carousel Pier.

Trees, rocks, cabins, airfield buildings, parked aircraft, turbine blades and boats can all cause a crash. Watch for the masts and sails as boats turn. You can still thread the ice arch at Penguin Passage if your wings clear the ice. Wakes, clouds, rainbows and fireworks are safe to cross.

Try a low pass along the boardwalk at Carousel Pier, then head north up Azure Bay to see the sailboats. In the mountains, follow the cable cars to Highwind Castle or follow the stream inland from the Mist Isles coast, past two cascades to the millpond. Look for the compass roses on the racing sails and the white gulls on the Scarlet Gull’s red canvas. Its radar marker follows the ship around its circuit.

### Free flight setup

Choose **Main menu → Free flight**. The map starts in your current region. Select a region to see its runway, landmark clue and night landing record. The chance encounter count covers all nine islands. The list below it groups the missing cards by the sky they need.

- **On the runway** starts you on a runway you’ve already visited.
- **Fly there** keeps your current position and guides you to an unvisited runway. Fly over the strip below 110 m to earn its plane and unlock runway starts.
- **Where I am** keeps your current position without tracking a runway, regardless of the region selected.

Choose **Change plane** to pick an owned aircraft in the hangar. Set the time and weather to see how much thermal lift to expect over the region’s land. Use **← / →** to change an option and **↑ / ↓** to move between groups, or use the D-pad or left stick. Press **Enter** or **A / ×** on a selected option, or choose **Fly**, to start. Starting replaces your current flight. Returning to the main menu discards the setup and keeps your flight and sky unchanged.

Turquoise diamonds on the radar mark discoveries. Choose a landmark in **Postcards** to track it, then select it again to return to runway guidance. In free flight, discoveries refill boost and give you rainbow trails for 18 seconds. Collect all 18 cards to unlock permanent rainbow trails in free flight.

## Inter-island deliveries

Open **Main menu → Courier**. Choose a departure on the map to see four contracts. Pick a card to preview its path, cargo rules, par time and fare. The board rotates after each delivery or when you choose **New offers**. It stays the same across reloads.

For a first trip, try the clear **Sunset Keys → Lavender Cape** contract. Hold climb to take off and head north. Climb to about 260 m for the crossing, follow the gold marker and line up with the runway. Release boost and brake as you descend. Touch down between the green bars at the approach end for 25 extra coins.

The clock starts when you power up for takeoff and stops on wheel contact at the destination. Pausing stops the clock. Each recovery adds four seconds. Landing elsewhere costs time and leaves the cargo aboard. Tap the flight objective to review or cancel. Starting another flight replaces the attempt.

### Daily contract and challenge links

Choose **Daily contract** on the deliveries board for the same departure, destination, cargo, path and weather as everyone else. It changes at midnight UTC, independently of progress and **New offers**. The draw uses local routes so every pilot can join. Finish an accepted job after midnight to receive the original fare. Try again to improve your daily time and stars.

Use **Copy challenge link** on a time attack result, a recorded flight in **Challenges**, a daily receipt or the completed daily card. The link carries the course number or UTC day and a time in hundredths of a second. Open the link directly or choose **Challenges → Paste a challenge link**. Friends can fly an older daily route or a flight they haven’t reached yet. Finishing a linked flight earns its plane and counts towards the Tour. The briefing lets them decline before replacing their flight. Beat the displayed time including penalties to win. Matching it is a tie. Each pilot can choose a powered plane. Daily flights also respect the cargo limits.

No account or score server is involved. Challenges use the local clock and rely on friendly competition. The offline file creates links to the hosted game. If clipboard access is blocked, copy the address from the prompt.

### Cargo and conditions

| Cargo | Flying advice |
| --- | --- |
| Perishable | Touch down by par. A late arrival pays half. |
| Fragile | Watch the smoothness meter. Hard turns, rolls, boost and gusts drain it. An empty meter halves your pay. |
| Heavy | Choose a land plane. Allow a longer takeoff roll and a slower climb. |
| Livestock | Keep the animals calm. A roll or a dive steeper than 30° halves your pay. |

On **Low pass** contracts, follow the gold marker through two gates in order. Stay below the indicated altitude above sea level from one gate to the next. Climbing above the ceiling resets the pair. Complete the pass before landing. These routes take you through river valleys, over the fjord or into the caldera.

Time of day and weather stay fixed for the contract. Clear pays ×1, night mail ×1.20, crosswind ×1.35 and squall ×1.55. Gusts still change as you fly. Your previous sky returns after the job.

### Stars, earnings and ranks

Earn **three stars** by meeting par, **two** within 25% over par and **one** for finishing later. A crash or half-pay result caps the rating at one star. The game saves the fastest time and highest rating for each contract, and tracks route records separately for direct flights and low passes.

- The base fare is 10 coins per kilometre along the planned path, including the low pass. Efficient flying and a gentle, level touchdown near the centerline each add up to half the base fare.
- Three stars add 25% of the base fare and two add 10%. The weather and streak multipliers apply to the fare plus bonuses, including the short-field bonus. Half-pay penalties apply last.
- Each clean, on-time delivery adds 10% to your next payout, up to ×1.50. Crashing, arriving late or damaging cargo clears the streak and its bonus.

All 72 runway pairs are repeatable. Unlocks use the direct distance between runways. Spending coins keeps your rank and routes intact.

| Rank | Deliveries | Unlock |
| --- | ---: | --- |
| Cadet | 0 | Local routes up to 7 km |
| Island courier | 2 | Regional routes up to 10 km |
| Air captain | 5 | All long-haul routes |
| Trailblazer | 10 | Copper Comet for 1,200 coins |
| Sky ace | 20 | Aurora Air for 2,400 coins |
| Fleet legend | 35 | Golden Wings for 4,800 coins |

Choose **Browse liveries** on the receipt or **Hangar → Liveries** on an owned plane. Buy a paint once and choose **Apply to fleet**. Lagoon Express costs 45 coins, Mango Tango 130, Glacier Mail 250 and Midnight Star 460. Switching between owned paints and the original factory colors is free. Paint is cosmetic. Deliveries leave the 54 campaign flights, records, ghosts and aircraft unlocks unchanged. Existing deliveries saved before contracts keep their original terms.

**Hangar → Wing trails** spends coins on fleet-wide trail colors. Wild rose costs 100 coins, Lime zest 350 and Sunburst 750. Choose a color to buy and equip it. Switching back to Standard or another owned color is free. Rainbow trails still take priority in free flight.

## Tour and Challenges

The **Tour** follows nine chapters of six flights each. Press **M**, D-pad left or the HUD **Map** button to open it in flight. Use **↑ / ↓** to browse chapters. Choose a powered plane, set the sky when available and press **Start flight**. Each chapter’s opening appears once before its first flight, whether you enter from the Tour, title screen or main menu. A flight already underway resumes without an opening.

All nine chapters open with a scene lasting 10 to 15 seconds. The chapter number and title appear while the scenery loads. Press any key or controller button, click or tap to skip from the title or any shot. In chapters 3 to 5, the first two shots use the route’s default sky. Chapters 6 to 9 use their first flight’s fixed sky throughout.

Whether you watch or skip, the final view stays still as the tower’s welcome replaces the last caption. Use the Start prompt for your mouse, keyboard, touchscreen or controller to take over. The flight clock stays at zero until then. Story captions and radio calls share the same white text on a dark blue background. With reduced motion, the title appears without a fade and each caption appears over a still view. Choose **Watch intro** in a chapter you’ve reached to watch again and return to the Tour without changing your flight.

Each first finish earns a different aircraft. **Next flight** uses the new aircraft if it has an engine. On **Chapter complete**, read the closing and choose **Continue** to return to the Tour. Select a completed chapter to reread both parts. The hangar lets you preview locked planes, return to the Tour or switch to an eligible plane midair.

Tour flights, time attack, deliveries, Flyby Run and challenge links need an engine. If your current or newly earned aircraft is a glider, Bluebird, the starting twin prop, flies in its place. Flight school always uses Firefly. Older glider attempts in powered events resume in Free flight. Your stars, times and ghosts stay intact.

The story picks up at the first unfinished flight. Older saves keep every plane, star, record and ghost. Flights finished out of order count toward chapter progress and can be replayed in **Challenges**. A chapter’s title and story stay hidden until you finish all earlier chapters. In **Challenges**, choose a region with a finished flight and select a course to race again. Use **← / →** to change regions, **↑ / ↓** to choose a flight and **Enter** or **A / ×** to start. Both modes record stars. Flights award stars for precision, style or time including penalties. Starting another flight replaces your current attempt.

- **Circuit** — Cross gold rings in order.
- **Roundup** — Approach the circling planes in order. Each one breaks out of its orbit and joins your V formation.
- **Airshow** — Roll as you approach each pink ring. When an instructor calls figures, use the displayed controls and enter and recover with level wings. A missed figure costs marks. The next call still comes.
- **Pursuit** — Boost to catch the lead plane. Stay within 180 m to accumulate formation time. Cruise speed matches the leader while close.
- **Sprint** — Hold boost as you cross each blue ring.
- **Grand tour** — Chain gold, pink and blue rings together.
- **Airdrop** — Approach the marker below 125 m with level wings. Supplies release automatically. On older routes, level your wings through the green parcel rings.
- **Navigation** — Follow the lights, steer by compass heading or plot a path past obstacles.
- **Rescue** — Fly through the gold rings until you pick up a radio signal. Follow the bearing and close in on the circling plane. Once it joins you, lead it through the rings with gentle turns. You lose half a second for each second the pilot falls out of formation.
- **Formation** — Hold the indicated position. When leading, turn and pitch gently. Watch your wingmen drift wide in a sharp turn and catch up when you straighten out.
- **Low flight** — Follow the line on the radar. Stay below the height shown to earn low metres. Flying too high or wide costs time. If you lose the line, **Retry leg** returns you to it.
- **Flyby Run** — Pass within 10 m of the oncoming pilots. Close passes and streaks improve your time.

On flights scored for **Style**, 55% earns two stars and 85% earns three. Each crash costs eight percentage points. **In formation** shows the share of time your team held position, averaged across the wingmen. The result includes any marks for figures. A low score still earns the plane.

Watch for calls from the tower during a flight. The objective can change while you fly. In a radio search, turn toward the bearing and watch the signal bars or listen for faster pings. For a runway finish, line up with the strip and let the plane roll to a stop. **Retry leg** on final gives you another approach.

The tower gives each flight its own briefing. The map shows the route, with a white dot at the start and colored dots for special gates. Short runs alternate with longer crossings, chases and climbs. Some flights fix the light and weather so you can always see the right cues or find lift.

Starting with **Sunset Keys**, revised routes have separate targets. A saved attempt or challenge link still flies its original course. **Challenges** shows the previous time until your first ranked finish on the new route sets a new best. Earned stars and planes carry over. If you recorded a ghost on an earlier course, you can still watch it after setting a new best.

Look for a white symbol beside the distance to the active ring. A **bullseye** means fly through, a **curved arrow** means roll and a **lightning bolt** means boost. Roll and boost gates also carry a badge you can see ahead of time. Look for a chequered rim at the finish.

Aim inside the four arcs for a **Perfect** pass. As you approach, a small arrow beside the arcs shows which way to steer. It’s gold if your current controls and the wind would take you outside the ring, white if you’d pass inside the rim. The arrow gets shorter as you line up. Within 30% of the ring radius from center, it disappears and the arcs turn mint. A check mark on a pink or blue ring tells you when your roll or boost is ready.

Perfect passes refill **10%, 15%, then 20%** of the boost meter on each successive ring, up to a full tank. Mint segments mark perfect passes. A gold segment means you cleared the ring outside the center and broke the streak. If you miss, turn back or tap **Retry leg**. Retrying or crashing breaks your streak and adds four seconds.

Each split shows how far ahead (−) or behind (+) you are at that checkpoint. The gold plane flies at three-star pace. Once you set a personal best, a mint ghost flies your recorded route. Use **Ghost** on a ring course in **Challenges** or **Pause → Settings → Ghost plane** to race gold, chase your best or hide the ghost. Recordings stay on this device. Gold splits allow extra time for climbs and turns. Previous-model times appear in Challenges until you finish a fresh run. Your existing stars, streaks and unlocks carry over. Only runs flown entirely on the current model set the new pace or supply a ghost.

**Assisted** and **Manual** have separate best times, streaks and ghosts. The selected mode also determines which delivery, daily, Flyby Run and Thermal climb records you see. With the new weather, both modes start a fresh set of race times and ghosts. Challenge links show the mode on the start button and select it when you accept. Changing mode during an attempt makes it unranked. You still earn stars, aircraft and delivery rewards.

Chain every ring in a single streak for a **Perfect flight** result in **Challenges**. Your longest streak is saved separately from your fastest time, so you can practice precision without losing your best replay.

In **free flight**, explore without a timer. Choose **Fly there** to track an unvisited runway. Fly above the strip below 110 m altitude for its special plane and a permanent runway start in Free flight. The outer edge of the flying area turns you back.

**Landing** works in free flight and during missions. Line up from either end, release boost and hold **Space** or **Brake** while descending. The plane flares automatically, touches down on the main wheels and settles into its rollout. On takeoff, watch the nose wheel lift first. Biplanes and bush planes raise their tails as they gain speed. On land planes, retractable gear lowers automatically on approach and folds away as you climb after takeoff or a go-around. You can also touch down at normal cruise speed if you have enough pavement to stop. If the HUD warns that the runway is too short, climb and circle back. Use the climb key or boost to take off. If you stopped close to the end, the plane turns around for takeoff. Your mission checkpoint stays intact.

**Manual runways.** Press boost to start rolling, steer against the crosswind and pull up at the rotation cue. Brake to abort. On final, brake, level the wings and ease the nose up just before touchdown. Ground effect softens the descent. Aim for less than 3.5 m/s down. You can touch down at cruise speed if you have enough runway to stop. A hard landing can bounce, and a very steep impact can crash. Add power and climb to go around. Braking after touchdown, flight school and water operations stay assisted.

**Amphibious floatplanes.** Each pontoon carries a main wheel and a small swivelling nose wheel. The extra weight puts Heavy cargo over the payload limit. In **Assisted**, the default, wheels lower automatically when you line up with a runway and retract after takeoff or for a water landing. The **Auto** indicator shows their position.

In **Manual**, press **G**, press **D-pad down** or tap the wheels button to change the gear in flight. Check for **Wheels down** before landing on a runway and **Wheels up** before landing on water. Give the wheels time to move. Touching water with even partially extended wheels flips the plane.

**Water landings.** Try the Alpine Peaks lake, a quiet stretch of river, the Sunset Keys oasis or the shallows around Palm Atoll. Level your wings, hold **Space** or **Brake** and descend until the HUD reads **On water**. Leave room to stop before the next bend or waterfall. Once you stop, steer to face a clear stretch, then use the climb key or boost to take off. Allow extra room to climb past rocks, boats and high banks.

**Island traffic.** Watch the yellow taxi lines on the east side of each runway. Arriving planes slow down, turn off onto the apron, stop briefly and taxi back for their next flight. Look south of Azure Bay for floatplanes on the water. Trips between islands vary each flight and resume with your save. Traffic keeps moving when you park. Pilots can wait for you to clear the runway or go around on approach.

**Hill railways.** In Emerald Reach, follow the winding road from the airfield to the foot of the Temple of the Sun. A diesel winch hauls two cars that pass halfway up the mountain. Watch the round observation cabins pivot to keep their floors level on the climb. Look for gold cars under jade roofs here, orange cars at Canyon Launchpad and red cars at Highwind Castle, where the upper platform meets the cable cars to the summit. The station clocks follow the game’s time of day.

**Trains and country roads.** Follow the dashed railways and solid roads on the map or radar to explore 47.2 km of routes across all nine regions. Azure Bay’s steam passenger train and Copper Canyon’s yellow diesel freight train take the longer branch on alternate trips. Follow the steam plume above the coastal arches. On a low pass, watch the rods turn the big red wheels and look for the two passengers on the back deck of the glass-domed coach. Over the canyon trestles, follow the tank cars and timber wagon back to the red caboose.

![The Azure Bay steam train crossing the viaduct after dark, with its headlight shining along the rails](docs/azure-bay-express.jpg)

**Station spotting.** Follow the steam train to the copper dome in Azure Bay. All four faces of the clock tower show the game’s time. At dusk, look for the row of lights under the curved canopy. In Copper Canyon, the yellow gantry crane marks the freight depot.

![A steam train beside the water tower and vaulted platform at Azure Bay station](docs/azure-bay-station.jpg)

In Sunset Keys, Lavender Cape and Mist Isles, three-car diesel trains call at a middle stop and reverse at the end stations. Look for the sail canopies in Sunset Keys, purple awnings in Lavender Cape and red signal boxes in the Mist Isles. Watch the white headlights switch to red as the other cab takes the lead. Each line has a footpath from one platform to a road. Follow delivery trucks through the forks in Azure Bay and Lavender Cape, or look for cars rounding the turning circles in Emerald Reach and Polar Sound. Headlights and lit carriage windows stand out after sunset.

**Low passes.** The altimeter reads height above sea level. When you skim the water or cross a ridge, leave room for the lowest part of the plane. Banking lowers one wingtip, and a propeller or extended wheel can touch before the fuselage does.

**Watch for traffic.** Red dots on the radar show planes near your altitude. Cruising planes bank into turns, climb ahead of ridges and descend on the far side. Wingtip strikes count. After a collision or terrain crash you automatically respawn with three seconds of protection from traffic and scenery. You still need to clear the ground and water. Missions keep your progress and add four seconds. The translucent pace plane is a ghost and is safe to cross.

**Unlock Sundog.** Pass within 10 m of another plane and clear it without touching to refill half your boost. Five near misses across any flights unlock a sport jet.

## Flyby Run

Choose **Main menu → Challenges → Start run** to face nine oncoming planes. Starting a run replaces your current flight. Steer just above or beside each plane. On final approach, a mint check predicts a close pass and **Dodge** warns of a collision if you hold your current course. A turn or a gust can change the prediction.

Each safe pass within 10 m earns 100–200 points based on the closest gap between the two airframes. Hold boost at the closest point for 50 extra points. Consecutive passes multiply the whole award up to **×5**. A miss or collision with a challenger breaks the chain.

The scorecard shows your closest gap, longest streak and each pass. A lightning bolt marks a boost bonus. Your best score stays on this device and travels with exported saves. Choose **Instant replay**, continue into **Free flight** or press **R** or controller **X / □** to try again.

## Thermal climb

Choose **Main menu → Challenges → Thermal climb → Start climb**. You start about 300 m above Copper Canyon at 13:00 in Clear skies. The club uses your selected glider or the first glider you own. If you own none, you can borrow Comet for the event.

Look ahead and a little to the right for circling birds. Slow down and follow them in a gentle turn. Watch the variometer and shift your circle towards the strongest lift. The clock shows the time left and your greatest height gain above the starting altitude, rounded to the nearest metre. Losing height won’t lower your score.

The attempt ends after three minutes, on landing or on a crash. The result shows your score and previous best. Choose **Instant replay** to review your turns or **Fly again** to start a fresh attempt. Assisted and Manual have separate bests, included in exported saves. Switching flight modes mid-attempt makes it unranked.

## Back up and restore progress

The game saves automatically in this browser profile at the current address. **Clearing site data removes the local save and offline cache.** Before clearing data, changing devices or switching to an installed app, choose **Pause → Settings → Export save**. Keep the downloaded JSON file outside the browser. It includes your hangar, progress, logbook, postcards, deliveries, daily record, coins, liveries, wing trails, settings, active flight, lesson checkpoint and available best-run replays. Instant replay stays in memory.

Choose **Import save**, select the JSON file and confirm to replace the current save and reload. Export first if you want to keep both saves. The game checks the file before asking you to replace anything. Backups are manual and stay on your device unless you transfer them.

## World scale

One world unit equals one metre. Each aircraft keeps its wingspan on the apron, in traffic and in the air. For scale, a village storey is 2.8 m, a main road lane is 3.5 m wide and the rails are 1.435 m apart. The islands are close together for short flights. Wildlife, carousel horses and flying encounters use exaggerated proportions so their silhouettes read from the cockpit. Adult penguins stand about 4 m tall. Cars stay within their lanes and use contrasting roofs to stand out from above.

## Verification

GitHub Actions runs on pushes and pull requests. The main job installs locked dependencies, runs the simulation suite, builds the game and checks its size. Six independent Chromium jobs check campaign rewards, offline restoration, flight school, solo deliveries, French layouts and career features. Each reports its result even if another check fails.

Run `npm run build`, `npx playwright install chromium` and `npm run budget` locally. The limits are 2,000,000 bytes for the standalone HTML and 825,000 bytes gzipped. The benchmark uses Chromium with SwiftShader at 640 × 360 on High. It allows 20 seconds from cold navigation to the first rendered frame. After warm-up it checks ten frame intervals in flight and ten each across the openings of chapters 1 and 3, with limits of 1,800 ms for the median and 2,500 ms for the 90th percentile. A one-pixel readback synchronizes each frame. SwiftShader uses the host CPU. The first Ubuntu runner measured a median of 1,941 ms, so `npm run budget -- --github-runner` allows 2,600 ms median and 3,500 ms at the 90th percentile. Both profiles enforce the same size and cold-start limits. GitHub Actions runs `npm run budget -- --size`, which skips the benchmark, because frame times vary too much between its runners. Run the full budget locally before a release. Measure real player performance on the intended hardware.

Run `node check.mjs fps` after building to benchmark hardware WebGL in Chromium (Vulkan on Linux). Use `node check.mjs fps path/to/AzureAirClub.html` to compare a saved build on the same machine. The benchmark flies the opening course at 1920 × 1080 on High with fixed traffic, visitors and simulation steps. Add `--forest` to either command for a low pass over the trees, meadows and rocks in Azure Bay. Both routes discard 30 warm-up frames, then measure 180 frames. Add `--journey` to fly for 90 seconds instead and count the frames that miss 60 fps while new scenery streams in.

The default benchmark waits for the GPU with a one-pixel readback each frame and reports rendering throughput before display and compositing. Compare the two canvas checksums across runs to check the sampled frames. Use `node check.mjs fps --uncapped` to measure the browser’s animation frame rate with the frame limit and VSync disabled. This mode skips readbacks and screenshots so the CPU and GPU can work on different frames. Add `gpu` to other Chromium checks such as `node check.mjs gpu shadows` to request hardware rendering.

Run `node check.mjs tour` to check chapter openings from the title, main menu and Tour, progress, out-of-order saves, time attack, linked flights, Flyby Run and phone layouts. Screenshots go in `node_modules/.cache/planes-check/tour/`, including `opening-fr-*` for chapter 1 and `opening-2-fr-*` through `opening-9-fr-*` for the rest. They show the French chapter titles and each shot on desktop and phones in both orientations, including 320-pixel portrait views for every chapter.

Run `node tests/story-browser.js` and `node tests/display-browser.js` for automated Tour flights in Chromium. They exercise crashes, retries, checkpoint reloads, finishes and previous-course saves. Use `node tests/display-browser.js --season` for all 54 flights from a fresh save and `node tests/display-browser.js --devices` for mouse and simulated controller input.

Run `node check.mjs free` to check Free flight setup, starts, sky changes, cancellation, and phone layouts in all three languages. Screenshots go in `node_modules/.cache/planes-check/free/`.

Run `node check.mjs menus` to verify first launch, Continue, quitting and resuming, the main menu, phone layouts, French and Spanish, and challenge links. The desktop and phone screenshots go in `node_modules/.cache/planes-check/menus/`.

Run `node check.mjs career` to exercise the logbook, Spanish controls, daily contract, reload, challenge links, credits and wing trails. Use the [first-time pilot playtest](docs/playtesting.md) for human feedback on the learning curve and delivery range.

Before each release, replace the lists in [src/release-notes.json](src/release-notes.json) with short descriptions of what changed for players since the last deployment, including bug fixes. Write the same changes in English, French and Spanish. The incoming service worker carries the notes so older games can display them before reloading.

Run `node build.js --check-release` to check the release without publishing. `npm run deploy` runs this check automatically. It compares the new service worker with the one on azureair.club and stops if it cannot verify the live notes or a changed worker lacks a new note in any language. Redeploying the identical worker does not prompt players to reload. Local builds with `npm run build` still work offline.

Run `npm run deploy` while signed in to the hosting account to rebuild and publish `dist/` to the `planes-game` Worker. The Worker serves azureair.club and permanently redirects planes-game.ca, preserving challenge links. The old origin handles service worker updates to retire its offline cache and opens `/recover` for save imports. Run `node check.mjs live all` to exercise the deployed game in Chromium.

- `npm test` runs deterministic flight simulations using the game's physics and checkpoint logic, including digital and analog control runs, course timing, fleet rewards, landings, recovery and traffic trajectories over mountains.
- After `npm run build`, run `node check.mjs platform` to check the loading screen with delayed downloads and reduced motion, Auto on a simulated slow display, mobile ring symbols, fullscreen, a simulated install prompt, file export, invalid and cancelled imports, offline restoration, localized update prompts and offline update activation in Chromium.
- After `npm run build`, run `node check.mjs school` for the guided delivery in Chromium. Add `touch` to fly it in French with the touchscreen controls. Both checks reload mid-flight, verify the landing reward, restore First Flight and test the slalom, air show, stall recovery, missed rings and replay.
- After `npm run build`, run `node check.mjs audio` to render the fleet at idle, cruise and full boost in an `OfflineAudioContext`. It checks engine levels, spectra and peaks across plane changes and compares pitch in climbs, level flight and dives in both flight modes. It then tests the horn, radio, waterfall, music, mute and pause in offline Chromium.
- After `npm run build`, run `node check.mjs french` to check browser language detection, language and graphics preferences across reloads, and French layouts in Chromium.
- After `npm run build`, run `node check.mjs delivery` to fly from Sunset Keys to Lavender Cape in Chromium, buy and apply Lagoon Express, and verify the stars, payout and paint after reload. It also checks a fragile crosswind contract through the caldera, including mid-flight reload and cancellation. The test uses keyboard controls with a fixed frame clock and stores screenshots in `node_modules/.cache/planes-check`.
- `node check.mjs dynamics` checks manual takeoff, resuming a loop, and the glider hangar on desktop and mobile.
- `node check.mjs inputs` checks mouse steering, button combinations, controller flight and menus, disconnect pause and saved preferences in Chromium using simulated gamepad input.
- `node check.mjs reactions` captures low passes over sheep, flamingos and gulls, and checks the French runway call with sound off.
- `node check.mjs effects` captures lighting, weather and aircraft effects, including a rain shaft on approach and inside the core. Run `node check.mjs studio` to check the photo sliders and PNG export.
- `node check.mjs blur` compares the centre and edges of a fixed low pass, checks the reduced motion preference and saves a long exposure.
- `node check.mjs studio` checks cockpit and photo mode, PNG export, instant and saved replays, paused progress and responsive layouts. Add `touch` to run with touch enabled.
- `node check.mjs touch race` checks a perfect finish, saved ghost, checkpoint splits, quick restart, stick steering, retry and roll taps in Chromium.
- `node check.mjs landmarks` captures all nine landmarks in free flight, including the launchpad before and during liftoff.
- `node check.mjs streets` checks the new approaches to villages, hill railways, the ferry landing and landmark courtyards. Use `VIEWS=ferry,launch-rail,mill-road node check.mjs streets` for a short tour.
- `node check.mjs houses` captures a low pass over each village and a midnight pass over Polar Sound.
- `node check.mjs transport` checks the steam and freight loops, their stops and the original country roads in Chromium. Use `VIEWS=evening-express,cape-night node check.mjs transport` for dusk and night views.
- `node check.mjs network` checks the branches, regional trains, stations, country roads and map. Use `VIEWS=keys-express,coast-arches,village-road node check.mjs network` for a shorter tour.
- `node check.mjs clouds` captures dawn, noon, sunset, a cloud tower, a pilot’s glory, the inside of a cloud, a squall, the moon and its reflection. The screenshots go in `node_modules/.cache/planes-check`.
- `node check.mjs landscapes` checks all nine regions and the polar night sky for WebGL errors. Use `VIEWS=slot,veil,dam,volcano,volcano-night,lava-lake,caldera-pass,fjord,watersheds node check.mjs landscapes` to capture selected views.
- `node check.mjs scenery` checks the runway, coastal approach, mountain crossing, Roundup join, pursuit leader, regional lighting, water shadows, jet boost and hangar preview in Chromium. Use `node check.mjs ipad scenery` for the WebKit tablet profile. Both check for WebGL errors and save screenshots under `/tmp`.
- `node check.mjs coast` captures close and wide views of the discoveries, the sailboats and their wakes. Use `VIEWS=shore,wheel,plaza,cutter,wake node check.mjs coast` for the bay only. Use `VIEWS=cutter,wake,fleet,gull,trawler,harbour-launch,quay-night` to inspect the boats. Use `VIEWS=stream,profile,pool,approach4350,approach3400,approach2050,approach800` to inspect Cloudmill Falls and the approach to a balloon flight.
- `node check.mjs explore` checks mission postcards, switching to free flight, landmark tracking, reloads, rainbow trails and the return to missions. Add `ipad` for the WebKit touch profile.
- `node check.mjs weather` checks time and weather controls, drift, pausing, reloading, a midnight runway approach and a change in wind. Add `ipad` to use the WebKit tablet profile.
- `node check.mjs beacon` checks all three lighthouses, night approaches, mist and daylight in WebGL. Add `quick` for the initial view, runway and towers.
- `node check.mjs shadows` measures how smoothly hangar shadows move across the runway at sunset from a fixed viewpoint. Add `ipad` to check the WebKit tablet profile.
- `node check.mjs traffic` checks floatplane splashdown, reload and takeoff. Add `amphibious` to check the wheel controls, runway landing, flip and elevated lake landing. Add `arrivals` to capture inter-island traffic on final approach and on the ground or water.
- `node check.mjs landing` tests a mid-mission landing, stop, reload and takeoff. Add `peregrine` to check a 3 m sea pass and a manual runway landing in Peregrine. Add `motion` for side views of the flare, touchdown, rotation and liftoff. Add `inverted` to reverse pitch and check that the setting survives a reload. Add `arrows` to fly with the arrow keys.
- `node check.mjs obstacles` checks tree and sailboat strikes, crash notices and respawns.
- `node check.mjs collision` checks Flyby Run, crash recovery and the permanent Sundog unlock in the offline build.
- `node check.mjs thermal` flies Thermal climb on desktop and phone layouts and checks the loan, lift, saved flight, results and restart.
- `node check.mjs flyby` checks the approach cue, boost bonus, scorecard, instant replay, restart and saved best score.
- `node check.mjs keyboard` tests quick taps, held keys, keyboard events without physical key codes and focus after closing menus. Use `node check.mjs ipad keyboard` with Playwright WebKit installed for the iPad profile.
- After `npm run build` and `npx playwright install chromium`, run `node check.mjs all reward` for offline browser checks. These exercise the HUD, Tour, hangar, flight controls, reload, mobile layout, unlocks and runway launches. The reward check resumes a simulated flight just before the final gate.
