import { missions, regions } from './world.js'

export const chapters = [
  [
    "Cadet season",
    "You join the club as a cadet in the year it hosts the grand airshow. Three jets cross the bay on your first morning, and the instructor wants to see what you can do.",
    "Welcome to the club, cadet. Show us a clean line.",
  ],
  [
    "Trade winds",
    "The club sends you east to fly with the dune pilots. The breeze picks up, and so does the talk of who will lead the airshow.",
    "Wind's up over the dunes. Hold your line and the keys will do the rest.",
  ],
  [
    "Under the canopy",
    "Rain over the jungle and a squadron that flies by ear. In the Pursuit flight, a silver plane you have never seen takes the lead.",
    "There's a silver plane in the pattern with no call sign. Keep your eyes open up there.",
  ],
  [
    "The stranger's wingtip",
    "The silver plane is back over the lagoon. Nobody at the club knows the pilot, and nobody has kept up for long.",
    "The silver plane is over the lagoon again. If you see it, stay close and see where it leads.",
  ],
  [
    "Smoke on the horizon",
    "A dark column rises behind you over the Caldera. The tower goes quiet, then calls every plane it can reach.",
    "All aircraft, the Caldera is venting. Finish your run and stand by for new orders.",
  ],
  [
    "Relief flights",
    "The airshow is called off. The club flies supplies through the fog instead, and you are trusted with your own route.",
    "No airshow this year. The islands need supplies more than a show. Fly it clean.",
  ],
  [
    "Night shift",
    "The longest crossings come after dark. The silver plane appears once more and, for the first time, waits for you.",
    "Runway lights are on for you. Someone in a silver plane asked which way you were headed.",
  ],
  [
    "Rebuilding the show",
    "The ash has settled and the club wants its airshow back. You are asked to fly in it.",
    "The show is back on, and your name is on the programme. Don't be late.",
  ],
  [
    "Plane Perfection",
    "Everyone you met on the tour forms up over the cape, with the silver plane on your wing. One flight left.",
    "Formation is waiting over the cape. Take the lead.",
  ],
]
export const ending = "The silver plane lands beside you. Its pilot founded the club years ago and has spent the season choosing who should lead the airshow. The club has its answer."

export const chapterFlights = regions.map(r => missions.filter(m => m.region === r))
export const nextFlight = records => missions.find(m => !records[m.id])
export const openFlight = (records, id) =>
  !!missions[id] && (!!records[id] || nextFlight(records)?.id === id)

export function chapterState(records, index) {
  const flights = chapterFlights[index]
  const finished = flights.filter(m => records[m.id]).length
  return {
    flights, finished, complete: finished === flights.length,
    open: openFlight(records, flights[0].id),
  }
}

export function tourPosition(records) {
  return nextFlight(records)?.region.id ?? regions.length - 1
}

export const starCount = records => Object.values(records).reduce((sum, r) => sum + (r.stars ?? 0), 0)
