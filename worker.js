// Old bookmarks (including #challenge links) keep their path, query and fragment.
// A service worker update must stay on its own origin to retire the offline cache.
export default {
  fetch(request, env) {
    const url = new URL(request.url)
    if (url.hostname !== 'planes-game.ca') return env.ASSETS.fetch(request)
    if (url.pathname === '/sw.js' && request.headers.get('Service-Worker') === 'script')
      return env.ASSETS.fetch(request)

    // A top-level window can read the original save even when third-party
    // storage is partitioned. Only the new game can receive the reply.
    if (url.pathname === '/recover' && url.protocol === 'https:')
      return new Response(`<!doctype html><title>Azure Air Club</title><script>
        if (opener) {
          let entries
          try {
            entries = Object.entries(localStorage).filter(([key]) =>
              key === 'planes.airclub.v1' || key.startsWith('planes.ghost.v'))
          } catch {}
          opener.postMessage(entries, 'https://azureair.club')
          close()
        } else location.replace('https://azureair.club/')
      </script>`, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Content-Security-Policy': "frame-ancestors 'none'",
        },
      })

    url.host = 'azureair.club'
    url.protocol = 'https:'
    if (url.pathname === '/Planes.html' || url.pathname === '/Planes') url.pathname = '/AzureAirClub'
    return Response.redirect(url.href, 308)
  },
}
