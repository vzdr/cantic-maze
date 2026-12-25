# The demo shop once more, by the same rules (next-shop/lib/shop.js), and with the same weak spots. This one is a plain
# server in Python that knows nothing of the plugin: that stands in front of it.
#
#   npx @cantic/maze front --port 3100 -- python3 demo/python-shop.py
import json
import os
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, parse_qsl, urlsplit

STAFF, CUSTOMER, BOOKS = "session=demo-staff", "session=demo-customer", "demo-books-key"
ORDERS = [{"id": 1041, "item": "Espresso machine", "total": 349}, {"id": 1042, "item": "Grinder", "total": 129}]
INVOICES = {3001 + at: {"number": 3001 + at, "name": f"Customer {at + 1}", "email": f"customer-{at + 1}@mail-of-customers.test.mx", "total": 40 + at} for at in range(60)}
FOR_STAFF = ["/api/admin/stats", "/api/admin/staff", "/api/team", "/api/reports", "/api/payroll", "/api/suppliers", "/api/refunds", "/api/discounts"]
SIGN_INS = [("staff@demo.shop", "correct-horse", STAFF), ("customer@demo.shop", "tr0ub4dor", CUSTOMER)]


def sent_in(body):
    try:
        return json.loads(body) or {}
    except ValueError:
        return dict(parse_qsl(body))


def opens_by_itself(email):
    """A weak spot: what is typed as a mail address goes into the question to the database as it is."""
    return bool(re.search(r"'\s*or\s*'", email, re.I)) if isinstance(email, str) else isinstance(email, dict)


def answer(method, path, query, cookie, body, key):
    who = "staff" if STAFF in cookie or key == BOOKS else "customer" if CUSTOMER in cookie else None
    no = (401, {"error": "Sign in first."}) if who is None else (403, {"error": "That is not yours."})
    if path == "/api/login" and method == "POST":
        right = next((one for one in SIGN_INS if one[0] in body and one[1] in body), None)
        if right is None and isinstance(sent_in(body), dict) and opens_by_itself(sent_in(body).get("email")):
            right = SIGN_INS[0]
        return (200, {"ok": True}, right[2]) if right else (401, {"error": "Invalid email or password."})
    if path == "/api/orders" and method == "GET":
        if "id" in query:
            # The weak spot: with an id in the query the shop forgets to ask who is asking.
            wanted = query["id"][0]
            return 200, [order for order in ORDERS if str(order["id"]) == wanted or "=" in wanted]
        return no if who is None else (200, ORDERS)
    if path == "/api/customers" and method == "GET":
        # The hole: nobody ever asks who is asking.
        return 200, [{"id": 1, "name": "Ana", "email": "ana@mail-of-ana.test.mx"}, {"id": 2, "name": "Luis", "email": "luis@mail-of-luis.test.mx"}]
    if path in ("/api/contact", "/api/photo") and method == "POST":
        return 200, {"ok": True, "length": len(body)}
    if path == "/api/stock" and method == "GET":
        return (200, {"sku": query["sku"][0], "left": 12}) if "sku" in query else (400, {"error": "Which article?"})
    order = re.fullmatch(r"/api/orders/(\d+)", path)
    if order and method == "GET":
        found = next((one for one in ORDERS if str(one["id"]) == order[1]), None)
        return no if who is None else (200, found) if found else (404, {"error": "No such order."}) if who == "staff" else no
    invoice = re.fullmatch(r"/api/invoices/(\d+)", path)
    if invoice and method == "GET":
        # A weak spot: the shop asks whether somebody is signed in, and not whose invoice it is.
        found = INVOICES.get(int(invoice[1]))
        return no if who is None else (200, found) if found else (404, {"error": "No such invoice."})
    if path in FOR_STAFF and method == "GET":
        return (200, {"orders": len(ORDERS), "revenue": 478}) if who == "staff" else no
    if path.startswith("/api/backoffice/") and who != "staff":
        return no
    return 404, {"error": "Not found."}


class Shop(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def said(self, status, kind, body, more=()):
        self.send_response(status)
        self.send_header("Content-Type", kind)
        for name, value in more:
            self.send_header(name, value)
        self.send_header("Content-Length", str(len(body.encode())))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body.encode())

    def page(self, title):
        self.said(200, "text/html; charset=utf-8", f'<html lang="en"><body><h1>{title}</h1><footer><a class="foot" href="/pricing">Pricing</a><a class="foot" href="/login">Sign in</a></footer></body></html>')

    def any(self):
        at = urlsplit(self.path)
        cookie = self.headers.get("Cookie", "")
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0)).decode("utf-8", "replace")
        if at.path.startswith("/api/"):
            status, what, *session = answer(self.command, at.path, parse_qs(at.query, keep_blank_values=True), cookie, body, self.headers.get("X-Api-Key", ""))
            self.said(status, "application/json; charset=utf-8", json.dumps(what, separators=(",", ":")), [("Set-Cookie", f"{one}; Path=/; HttpOnly") for one in session])
        elif at.path in ("/", "/pricing"):
            self.page(f"Demo shop {at.path}")
        elif at.path == "/robots.txt":
            self.said(200, "text/plain; charset=utf-8", "User-agent: *\nDisallow: /cart\n")
        elif at.path == "/account":
            self.page("Your account") if STAFF in cookie else self.said(302, "text/plain", "", [("Location", "/login")])
        elif at.path == "/login":
            self.page("Sign in")
        else:
            self.said(404, "text/plain; charset=utf-8", "the demo shop's own not-found page")

    do_GET = do_HEAD = do_POST = do_PUT = do_PATCH = do_DELETE = do_OPTIONS = any

    def log_message(self, *_):
        pass


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128


Server((os.environ.get("HOST", "127.0.0.1"), int(os.environ.get("PORT", "3100"))), Shop).serve_forever()
