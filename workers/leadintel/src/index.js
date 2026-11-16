// leadintel.sahelyon.com: a thin proxy in front of the LeadIntel app on Render.
//
// fetch:     forwards every request to the Render service, so visitors only
//            ever see leadintel.sahelyon.com.
// scheduled: pings the Render service on a cron (see wrangler.json) so the
//            free instance doesn't sleep and show Render's "waking up" page.

const ORIGIN = "https://leadintel-caddy.onrender.com";

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const target = new URL(url.pathname + url.search, ORIGIN);

    // Same method, headers and body; the Host header follows the target URL.
    const upstream = new Request(target, request);
    upstream.headers.set("X-Forwarded-Host", url.host);
    upstream.headers.set("X-Forwarded-Proto", "https");

    // Handle redirects ourselves so a redirect to the Render address can be
    // rewritten back to our own domain instead of being followed.
    const response = await fetch(upstream, { redirect: "manual" });

    const location = response.headers.get("Location");
    if (location && location.startsWith(ORIGIN)) {
      const headers = new Headers(response.headers);
      headers.set("Location", url.origin + location.slice(ORIGIN.length));
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }

    return response;
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      fetch(ORIGIN + "/", { headers: { "User-Agent": "leadintel-keepalive" } })
    );
  },
};
