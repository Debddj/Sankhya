const DENIED_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

/** Blocks browser cross-site requests to the local AI proxy routes. */
export function rejectUntrustedRequest(request: Request): Response | null {
  const origin = request.headers.get("origin");
  if (origin) {
    let originValue = "";
    try {
      originValue = new URL(origin).origin;
    } catch {
      originValue = "";
    }
    let requestOrigin = "";
    try {
      requestOrigin = new URL(request.url).origin;
    } catch {
      requestOrigin = "";
    }
    if (!originValue || !requestOrigin || originValue !== requestOrigin) {
      return new Response(JSON.stringify({ error: "Cross-site requests are not allowed." }), {
        status: 403,
        headers: DENIED_HEADERS,
      });
    }
  }
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return new Response(JSON.stringify({ error: "Cross-site requests are not allowed." }), {
      status: 403,
      headers: DENIED_HEADERS,
    });
  }
  return null;
}
