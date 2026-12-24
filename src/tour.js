import { courseFor, missions, regions } from './world.js'

export const chapters = [
  [
    "Cadet season",
    "You join the club as a cadet in the year it hosts the grand airshow. Three jets cross the bay on your first morning, and the instructor wants to see what you can do.",
    "Welcome to the club, cadet. Show us a clean line.",
    "Bring the patrol home in a V.",
    "Your first rolls. Watch for pink.",
    "Tuck in behind your instructor.",
    "Save your boost for blue.",
    "One lap to earn your stripes.",
  ],
  [
    "Trade winds",
    "The club sends you east to fly with the dune pilots. The breeze picks up, and so does the talk of who will lead the airshow.",
    "Stay low over the dunes. Look for the red sails of The Scarlet Gull.",
    "The dune pilots are circling. Round them up.",
    "Roll twice, then take a breather.",
    "Keep the local champion in sight.",
    "Here come the dune pilots. Pass close, wingtip to wingtip.",
    "Race the champion through the rings, then land at Sunset Keys.",
  ],
  [
    "Under the canopy",
    "Rain hides the jungle. The squadron here flies by ear. Listen for their radio signals and watch the bearing when the rain closes in.",
    "Follow Kingfisher River upstream. Keep below the treetops.",
    "Follow the bearing. Faster pings mean you’re close.",
    "Roll above the treetops.",
    "A clear stretch ahead. Take the gold rings.",
    "Climb early for the southern ridge.",
    "Gather the squadron and land in the rain.",
  ],
  [
    "The stranger's wingtip",
    "The silver plane is back over the lagoon. Nobody at the club knows the pilot, and nobody has kept up for long.",
    "The silver plane is over the lagoon again. If you see it, stay close and see where it leads.",
    "Skirt the outer reef.",
    "Copy the silver pilot’s rolls and loops. Let them go first.",
    "Into the clouds! Look for the white trail.",
    "Race across the lagoon.",
    "Two eights, opposite ways. Meet in the middle.",
  ],
  [
    "Smoke on the horizon",
    "The silver plane headed for the Caldera. The tower sends you out at sunset to check the route back to Copper Canyon.",
    "Cross the sea to Copper Narrows. Stay on this frequency.",
    "The ash is dropping. Find a way out along the river.",
    "One last rehearsal. Keep the radio on.",
    "Three pilots missed the recall. Bring them back together.",
    "Warn the crew at Canyon Launchpad. Make a low pass.",
    "Follow the scout between ash clouds, then land.",
  ],
  [
    "Relief flights",
    "The airshow is called off. The club flies supplies through the fog instead, and you are trusted with your own route.",
    "Stay level below 125 m. The parcels release automatically.",
    "The keepers will point the way. Follow their beams.",
    "The crews are at sea. Aim for the decks.",
    "Our guide knows a way through the fog.",
    "Mark a clear path for the supply planes.",
    "They’re following your route. Choose the order of the three drops.",
  ],
  [
    "Night shift",
    "The longest crossings come after dark. The silver plane appears once more and, for the first time, waits for you.",
    "The lights will come on as you approach. We’re counting on you.",
    "Drop supplies on the night shift.",
    "Head north. The ice arch is your way through.",
    "Silver waited for you. Fly together.",
    "Boost across the open sound.",
    "Bring the night crew home.",
  ],
  [
    "Rebuilding the show",
    "The ash has settled and the club wants its airshow back. You are asked to fly in it.",
    "The show is back on, and your name is on the programme. Don't be late.",
    "Gather the champion in gold, the jungle squadron and the scout in copper.",
    "Roll, loop, Immelmann. Keep the wings level between figures.",
    "Start at the castle and dive toward the lake.",
    "Race around the foot of the peaks.",
    "Two on your wings. Give them room to turn.",
  ],
  [
    "Plane Perfection",
    "Six flights to put the show together. By the last pass, every pilot you met will be on your wing.",
    "Formation is waiting over the cape. Take the lead.",
    "Gather the next act over the cape.",
    "Four on your wings. Lead the figures.",
    "One last chase. Stay close.",
    "Six on your wings. Bring them past the crowd.",
    "Eight on your wings. Finish on the runway.",
  ],
]
export const ending = "The silver plane lands beside you. Its pilot founded the club years ago and has spent the season choosing who should lead the airshow. The club has its answer."

export const chapterFlights = regions.map(r => missions.filter(m => m.region === r))
export const nextFlight = records => missions.find(m => !records[m.id])
export const runwayEnding = (s, records) =>
  !!(s.done && s.parked && !s.speed && courseFor(s)?.finale && !nextFlight(records))
export const openFlight = (records, id) =>
  !!missions[id] && (!!records[id] || nextFlight(records)?.id === id)

export function chapterState(records, index) {
  const flights = chapterFlights[index]
  const finished = flights.filter(m => records[m.id]).length
  return {
    flights, finished, complete: finished === flights.length,
    reached: index <= tourPosition(records),
  }
}

export function tourPosition(records) {
  return nextFlight(records)?.region.id ?? regions.length - 1
}

export const starCount = records => Object.values(records).reduce((sum, r) => sum + (r.stars ?? 0), 0)
