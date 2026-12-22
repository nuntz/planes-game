# Game releases

For every update that prompts players to reload, including a bug fix, replace the notes in `src/release-notes.json` before committing the release. Describe what changed since the last deployment in English, French and Spanish. Use the game's translated names for places and controls.

Publish with `npm run deploy` so the release check runs before upload. Verify the notes in the live service worker after deployment.
