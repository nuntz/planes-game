---
name: Azure Air Club
description: An airshow programme in navy glass and ring gold, laid over a bright world you can fly through.
colors:
  ring-gold: "#ffcf32"
  ring-gold-lit: "#ffdf62"
  gold-lip: "#b5670c"
  gold-wash: "#ffcc3214"
  diamond-mint: "#70ffe1"
  boost-cyan: "#4aefff"
  roll-pink: "#ff5a9c"
  coral-caution: "#ff9279"
  danger-red: "#bb2135"
  night-navy: "#092341"
  panel-top: "#163958"
  panel-deep: "#071b38"
  scrim: "#031b3699"
  white: "#ffffff"
  daylight-text: "#dfefff"
  haze-text: "#cde3f7"
  dusk-text: "#b6d3ea"
  tint-rest: "#ffffff11"
  tint-hover: "#ffffff24"
  hairline: "#ffffff33"
typography:
  display:
    fontFamily: "'Barlow Condensed', Impact, sans-serif"
    fontSize: "54px"
    fontWeight: 900
    lineHeight: 0.99
    letterSpacing: "-1px"
  menu:
    fontFamily: "'Barlow Condensed', Impact, sans-serif"
    fontSize: "clamp(23px, 3.9dvh, 43px)"
    fontWeight: 900
    lineHeight: 1
  headline:
    fontFamily: "'Barlow Condensed', Impact, sans-serif"
    fontSize: "42px"
    fontWeight: 800
    lineHeight: 1
  title:
    fontFamily: "'Barlow Condensed', Impact, sans-serif"
    fontSize: "30px"
    fontWeight: 800
    lineHeight: 1
  numeral:
    fontFamily: "'Barlow Condensed', Impact, sans-serif"
    fontSize: "43px"
    fontWeight: 800
    lineHeight: 1
  body:
    fontFamily: "'Figtree Variable', Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.5
  control:
    fontFamily: "'Figtree Variable', Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 800
  control-primary:
    fontFamily: "'Figtree Variable', Arial, sans-serif"
    fontSize: "17px"
    fontWeight: 800
  detail:
    fontFamily: "'Figtree Variable', Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 700
  label:
    fontFamily: "'Figtree Variable', Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 900
    letterSpacing: "0.12em"
  keycap:
    fontFamily: "'Figtree Variable', Arial, sans-serif"
    fontSize: "12px"
    fontWeight: 900
rounded:
  keycap: "5px"
  tile: "10px"
  control: "11px"
  inset: "14px"
  glass: "15px"
  pill: "20px"
  panel: "24px"
  round: "50%"
spacing:
  hair: "4px"
  row: "6px"
  tight: "8px"
  control: "14px"
  compact: "16px"
  panel: "28px"
  edge: "clamp(18px, 2.25vw, 40px)"
components:
  button-primary:
    backgroundColor: "{colors.ring-gold}"
    textColor: "{colors.night-navy}"
    typography: "{typography.control-primary}"
    rounded: "{rounded.control}"
    padding: "14px"
    width: "100%"
  button-primary-hover:
    backgroundColor: "{colors.ring-gold-lit}"
    textColor: "{colors.night-navy}"
  button-launch:
    backgroundColor: "{colors.ring-gold}"
    textColor: "{colors.night-navy}"
    rounded: "{rounded.glass}"
    padding: "0 29px"
    height: "52px"
  button-secondary:
    backgroundColor: "{colors.tint-rest}"
    textColor: "{colors.white}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "11px 16px"
  button-secondary-hover:
    backgroundColor: "{colors.tint-hover}"
    textColor: "{colors.white}"
  row:
    backgroundColor: "{colors.tint-rest}"
    textColor: "{colors.white}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "11px 16px"
  row-selected:
    backgroundColor: "{colors.gold-wash}"
    textColor: "{colors.ring-gold}"
    rounded: "{rounded.control}"
  menu-row:
    textColor: "{colors.white}"
    typography: "{typography.menu}"
    rounded: "{rounded.control}"
  menu-row-selected:
    backgroundColor: "{colors.ring-gold}"
    textColor: "{colors.night-navy}"
    typography: "{typography.menu}"
    rounded: "{rounded.control}"
  segment-selected:
    backgroundColor: "{colors.ring-gold}"
    textColor: "{colors.night-navy}"
    rounded: "{rounded.control}"
  badge-new:
    backgroundColor: "{colors.diamond-mint}"
    textColor: "{colors.night-navy}"
    typography: "{typography.keycap}"
    rounded: "6px"
    padding: "3px 7px"
  stat-tile:
    backgroundColor: "{colors.tint-rest}"
    textColor: "{colors.haze-text}"
    rounded: "{rounded.tile}"
    padding: "10px"
  panel:
    backgroundColor: "{colors.panel-deep}"
    textColor: "{colors.white}"
    rounded: "{rounded.panel}"
    padding: "{spacing.panel}"
  keycap:
    backgroundColor: "{colors.white}"
    textColor: "{colors.night-navy}"
    typography: "{typography.keycap}"
    rounded: "{rounded.keycap}"
    padding: "3px 8px"
---

# Design System: Azure Air Club

## Overview

**Creative North Star: "The Airshow Programme"**

The interface is the programme for a club airshow. Bold slanted headlines bill each act, numbers run down the side, and gold picks out what happens next. The show itself is the bright world behind it. Panels are printed on dark navy glass so the sky, the islands and the red racer supply the colour.

The voice is bright, sporty and welcoming. Headlines carry the energy in condensed italic capitals. The text beneath them is calm, rounded and friendly, in ordinary sentences. A first-time player should feel invited to fly, and a returning player should find the next act at a glance.

Density changes with the moment. In the air, small glass instruments sit at the edges and leave the flight line clear. In menus, the world stays visible but gives way: it is shaded on the title and main menu, and blurred behind every other screen. Photo mode leaves it untouched.

This is a civilian flying club and a game for casual players. The look rejects military styling, mobile-game clutter, generic web-app cards and simulator cockpit density.

**Key Characteristics:**
- The live 3D world is always the backdrop. No screen has a flat background of its own.
- Slanted condensed capitals for names, numbers and headings. Upright rounded text for everything else.
- Gold means "go" or "chosen". Mint means progress.
- Navy glass panels with a thin light edge and generous corners.
- One raised, pressable button leads into a flight.

## Colors

Dark navy surfaces hold two bright accents, borrowed from things the player flies through.

### Primary
- **Ring Gold** (#ffcf32): the colour of the rings. It fills the main action and the current choice in a menu, outlines the selected row, and sets small headings, stars, icons, ranks and the boost gauge. Text on it is always Night Navy (10.7:1).
- **Ring Gold, Lit** (#ffdf62): the hover state of a gold fill.
- **Gold Lip** (#b5670c): the solid lower edge of the launch button. It is an edge colour only.
- **Gold Wash** (#ffcc3214): the faint fill behind an outlined, selected row.

### Secondary
- **Diamond Mint** (#70ffe1): the colour of the postcard diamonds. It marks things achieved or in the player's favour: complete, collected, earned, ahead, perfect, rising. It also marks the back link, the "New" badge, the offline-ready dot and the focus ring.

### Tertiary
These belong to flight. They colour ring markers and feedback, and stay out of menu decoration.
- **Boost Cyan** (#4aefff): boost rings.
- **Roll Pink** (#ff5a9c): roll and loop rings.
- **Coral Caution** (#ff9279): over par, damaged cargo, flying too high on a low pass.
- **Danger Red** (#bb2135): a collision warning on an oncoming plane, with white text (6.2:1).

### Neutral
- **Night Navy** (#092341): the ink on gold, mint and white.
- **Panel Top** (#163958) to **Panel Deep** (#071b38): the panel gradient, running at 120 degrees from lighter top left to darker bottom right.
- **Scrim** (#031b3699): the veil over the world behind a panel.
- **White** (#ffffff): headings, controls and values.
- **Daylight Text** (#dfefff): paragraphs.
- **Haze Text** (#cde3f7): supporting lines and tile labels.
- **Dusk Text** (#b6d3ea): the quietest text, for row details and locked items. It keeps 5.0:1 on the lightest tinted row.
- **Rest Tint** (#ffffff11) and **Hover Tint** (#ffffff24): white laid over a panel to make rows and tiles.
- **Hairline** (#ffffff33): panel borders and dividers.

### Named Rules
**The Gold Means Go Rule.** A panel has one gold-filled action. Any other gold fill in it is the player's current selection.

**The Mint Is Earned Rule.** Mint reports progress or a good result. It never fills a main action.

**The Ink on Gold Rule.** Text on gold or mint is Night Navy. White on gold is only 1.5:1.

**The One Mint Rule.** New work uses Diamond Mint (#70ffe1). The stylesheets contain about a dozen close mints, such as #66ffdb, #63ffdb and #76ffdd. They are drift, not a scale.

## Typography

**Display Font:** Barlow Condensed (with Impact, sans-serif)
**Body Font:** Figtree Variable (with Arial, sans-serif)

**Character:** Barlow Condensed is always bold and nearly always italic capitals, like the lettering on a race plane. Figtree is round, upright and heavy enough to read over moving scenery.

### Hierarchy
- **Display** (900 italic, 54px, 0.99): the Azure Air Club wordmark. On the title screen it grows to min(17vw, 14dvh).
- **Menu** (900 italic, clamp(23px, 3.9dvh, 43px), 1): main menu rows. The last three rows are smaller, at clamp(20px, 3dvh, 32px).
- **Headline** (800 italic, 42px, 1): screen titles. It drops to 30px at 800px wide and below.
- **Title** (800 italic, 30px, 1): panel headings, flight names and plane names. It drops to 23px at 800px wide and below.
- **Numeral** (800 italic, 43px, 1): speed and altitude. The same style runs smaller for split times and chapter numbers.
- **Body** (600, 15px, 1.5): paragraphs, 13px at 800px wide and below.
- **Story caption** (700, 1.4) uses white Figtree for narration and radio dialogue. Use `.storyCaption` on menu panels and add `.glass` over the world. For all nine chapter openings, centre the chapter number above the translated title on one shared caption. Show it immediately on a deep blue background for at least 1.5 seconds while the first view loads. Keep Skip available throughout. Fade the background away only when the view is ready. With reduced motion, cut directly to each still. Keep the lower edge of the narration fixed as Skip changes to Start, letting longer translations wrap upward. Freeze the final view behind the tower call and show the start button for the active input. Keep the music playing and the flight clock at zero until the player starts. Use the same caption over the final landing for the ending. In flight, use the HUD’s message position to clear the controls.
- **Control** (800, 15px): rows and secondary buttons. Primary buttons use 17px.
- **Detail** (700, 13px): the second line or right-hand value of a row.
- **Label** (900, 13px, 0.12em, uppercase): the small gold heading above a title. HUD gauge labels use 11px in pale blue.
- **Keycap** (900, 12px): keyboard and controller prompts.

Clocks, distances and scores that update use tabular numerals.

### Named Rules
**The Slant Rule.** Barlow Condensed names and counts things. Sentences, buttons and settings are set in upright Figtree. The in-flight launch button is the exception.

**The Two Fonts Rule.** Only these faces ship: Figtree Variable, and Barlow Condensed at 700, 800 italic and 900 italic, in their Latin subsets. The offline build has a size budget, so another face or weight has to earn its bytes.

**The Three Languages Rule.** Every label must fit in English, French and Spanish. French is usually the longest. Let text wrap or the column flex. Never cut a label off.

## Layout

**In flight**, the objective, progress and timer share the top left corner. Navigation sits in one strip at the top right, with the weather beneath it. The minimap sits at the bottom left, gauges at the bottom right and the compass at the top centre. The wordmark stays on the title screen and main menu. The launch button and feedback sit low in the centre. The middle of the view belongs to the flight. Screen edges use the fluid edge margin (clamp(18px, 2.25vw, 40px), 11px on small screens) and always respect the device's safe areas.

**The title and main menu** are full-bleed. The title centres its wordmark above and two stacked actions below, leaving the racer clear between them. The main menu lists its rows down the left and places one summary panel at the lower right. At 730px wide or less the summary goes away and the rows take its space. The title footer holds the three languages as buttons, with the current one underlined in mint.

**Mode screens** (Free flight, Tour, Courier, Challenges, Flight school, Hangar, Pilot, Settings) fill the viewport up to 1600px, with a header strip, up to three columns and a hint line at the bottom. Column gaps are 1.65vw. Type inside scales from the screen's own size, clamp(13px, 1.12vw, 17px).

**Dialogs** (Pause, Liveries, results) are a single centred panel. Widths run from 460px for short messages to 950px for two-column work. Panel padding is 28px, or 16px on small screens.

**Rhythm.** Rows stack 6px apart, related controls 8px apart, and contents within a control 14px apart. Two-column dialogs use a 28px gutter.

**Responsive behaviour.** Mode screens go from three columns to two at 980px and to one at 730px. Dialogs stack at 620px. HUD labels drop away before HUD controls do. Short landscape phones have their own rules, from 550px high and below. At 720px wide or on a touch device, the stick and round buttons replace the keyboard hints.

### Named Rules
**The Clear Flight Line Rule.** Nothing covers the centre of the view while the player is flying. Timing and feedback sit outside the reticle.

**The Same Screen, Four Inputs Rule.** Keyboard, mouse, controller and touch share one layout. Only the hints change. Touch opens a main menu row on the first tap, because a finger can't point without choosing. New controls are at least 44px high, and menu text is at least 12px.

## Elevation & Depth

Depth comes from glass over a living world. Panels are nearly opaque navy gradients with a thin light border and a wide, soft shadow. Behind them, the world is dimmed and blurred by 7px, or 12px on mode screens. Inside a panel there are no more shadows: rows and tiles are white tints, and selection is a gold outline or fill.

The exception is the button that starts the show. In-flight launch and Continue on the title screen have a solid gold lip, so they look pressable against open scenery.

### Shadow Vocabulary
- **Panel** (`box-shadow: 0 24px 68px #09234177`): dialogs over the blurred world.
- **HUD glass** (`box-shadow: 0 5px 14px #05244433, inset 0 1px 1px #fff1`): small instruments over open sky.
- **Launch lip** (`box-shadow: 0 4px 0 #b5670c, 0 8px 20px #03204460`): the launch button. It halves while pressed. Continue uses the same construction with `0 5px #b58100, 0 8px 22px #02152a66`.
- **Keycap lip** (`box-shadow: 0 2px 0 #adc5df`): keys shown in flight and in control guides.

### Named Rules
**The One Raised Button Rule.** The solid lip is reserved for the main way into a flight. Buttons inside panels stay flat, including gold ones.

**The World Shows Through Rule.** A menu may dim or blur the world. It never replaces it with a flat colour.

## Shapes

Two shapes work together: generous rounded rectangles for things you read or press, and a fast slant for things that move or count.

- **Corners** grow with the object: keycaps 5px, tiles 10px, rows and buttons 11px, inset blocks 14px, HUD glass 15px, panels 24 or 25px. Map markers and the region label are pills. Close buttons, touch buttons and the stick are circles.
- **The slant** appears in the italic capitals, the winged emblem, and progress bars skewed 16 degrees and cut into segments. The boost gauge has ten segments. An objective bar has one per ring.
- **Borders** are 1px and light: 20% white on panels, transparent at rest on rows, gold when selected.
- **Photographs** in the postcard album are the one playful break. Collected cards have a cream border and tilt 3 degrees.
- **Icons** are 24-unit line drawings with a 2px round stroke in the current text colour, usually shown at 14 to 21px. A few, such as play and pause, are solid.

## Components

Controls should feel quick and confident. They respond in 160ms, lift 2px under a mouse and settle to 97% when pressed. The lift applies only to devices with a fine pointer. Reduced motion removes the lift and the transitions in the HUD, title, main menu, Pause and mode screens. Other dialogs lose the transitions but keep the lift.

### Buttons
- **Shape:** gently rounded (11px), usually the full width of their column.
- **Primary:** Ring Gold with Night Navy text, 800 weight at 17px. A right-pointing arrow follows the label when it opens or starts something. Hover brightens to Ring Gold, Lit.
- **Launch:** the in-flight call to action. Slanted 24px capitals on a gold gradient, with a pale top edge and the solid lip.
- **Secondary:** a white tint with white text, the same shape as primary. Hover lightens the tint. "Quit to main menu" uses a light outline to stand apart.
- **Focus:** a 3px Diamond Mint outline, 2 to 3px clear of the control so navy shows between the ring and a gold fill. Where the button sits on open scenery, as Continue does, use an inset Night Navy outline.
- **Disabled:** 55 to 62% opacity, with no hover movement.

### Rows
- **Style:** the workhorse of every list. White tint, 11px corners, name on the left, and detail or value on the right in Dusk Text.
- **Selected:** gold outline over Gold Wash, with the key value in gold.
- **Done:** the value turns mint and says so in words, such as "Done" or "Complete".
- **Locked:** Dusk Text, with "Locked" or a padlock and the way to unlock it.

### Segmented Choices
- Equal-weight options in one line, such as time of day, weather and start. The chosen option is filled gold. Options wrap on narrow screens.
- The Pause menu uses mint (#86ead9) for the chosen option.

### Panels
- **Corner Style:** 24px, or 25px on dialogs.
- **Background:** the Panel Top to Panel Deep gradient. Mode and summary panels use a slightly translucent version.
- **Border:** one light hairline.
- **Heading:** a small gold uppercase label, then a slanted title. The label says where you are, the title says what it is.
- **Shadow Strategy:** see Elevation & Depth.

### Stat Tiles
- A row of equal tinted tiles (10px corners, 10px padding). Label above in Haze Text, value below in white Figtree at 850 weight. The value to beat turns gold.

### Badges and Hints
- **New:** a small mint badge with navy text. It marks something genuinely fresh, such as today's contract, and never animates.
- **Keycaps:** white keys with navy text, followed by the action in plain words. The hint line shows only the prompts for the input in use.

### Navigation
- **Main menu:** large slanted rows. Moving to a row selects it, fills it gold and previews it in the summary panel. The preview holds while the mouse crosses other rows on its way to the summary button. A thin rule separates ways to fly from everything else.
- **Saved flights:** offer Resume flight in gold with its progress, and Restart flight below it as a secondary button. Before any other start, say "Starting replaces your current flight." above the button.
- **Mode header:** a mint "Main menu" link with a back arrow, the screen title, one line of progress, then the profile strip of rank, coins, planes and stars.
- **Pause tabs:** the active tab has mint text, a faint mint glow and a 3px underline.

### Flight HUD
- Small glass plates with gold icons, slanted numerals and pale labels. Plates shrink on small screens instead of rearranging.
- Rings and their markers share a colour and always pair it with a symbol or word: gold to fly through, cyan to boost, pink to roll.
- A split result shows a coloured left edge for about a second and a half. A soft flash at the screen edges echoes it, except with reduced motion.

### The Atlas
- One map of all nine regions, reused wherever a place is chosen. Region names are dark pills. Gold marks the departure or selection, and mint marks the destination.

### Rewards
- Stars pop in one after another over 420ms, 150ms apart. Results rise 6px over 240ms. With reduced motion they simply appear.

## Do's and Don'ts

### Do:
- **Do** keep the live world visible behind every menu, shaded or blurred.
- **Do** give each panel one gold action, and set its label in Night Navy (#092341).
- **Do** use Diamond Mint (#70ffe1) for the focus ring on every screen, with a 2 to 3px gap. The base style and photo mode still use gold and need updating.
- **Do** pair colour with a word, icon or symbol. "Complete", "Locked" and ring symbols already do this.
- **Do** head a panel with a small gold label and one slanted title.
- **Do** check new screens in all three languages, at 1440 × 900 and 390 × 844, and in a short landscape window.
- **Do** make new controls at least 44px high, and show hints only for the input in use.
- **Do** honour reduced motion by removing movement while keeping the information.

### Don't:
- **Don't** use military or combat styling: camouflage, stencil lettering, target locks or rank insignia.
- **Don't** add mobile-game clutter: pulsing offers, badges on everything, loot-box shine or stacks of currencies.
- **Don't** make it look like a generic web app, with white cards, grey dashboards or plain sans-serif headings.
- **Don't** pack the interface like a simulator cockpit, with walls of dials, tiny technical readouts or jargon.
- **Don't** set paragraphs or settings in Barlow Condensed.
- **Don't** put the solid gold lip on buttons inside panels.
- **Don't** introduce another mint, gold or navy when an existing one fits.
- **Don't** place anything over the centre of the view during flight.
