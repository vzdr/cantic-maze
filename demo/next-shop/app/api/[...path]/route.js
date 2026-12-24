import { answer, note } from "../../../lib/shop";

// Everything under /api that the shop has, by the shop's own rules.
async function shop(request) {
    const url = new URL(request.url);
    const body = request.method === "GET" || request.method === "HEAD" ? "" : await request.text();
    const cookie = request.headers.get("cookie") ?? "";
    note({ method: request.method, address: url.pathname + url.search, cookie, ours: request.headers.has("x-decoy-inner"), body });
    const said = answer({ method: request.method, pathname: url.pathname, search: url.search, cookie, body, key: request.headers.get("x-api-key") ?? "" });
    return Response.json(said.body, { status: said.status, headers: said.setCookie ? { "set-cookie": said.setCookie } : {} });
}

export { shop as GET, shop as POST, shop as PUT, shop as PATCH, shop as DELETE };
