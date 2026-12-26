# A small app that knows nothing of Cantic Maze. It could be in any language.
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SIGN_IN = '<h1>Shop</h1><form method="post" action="/login"><button>Sign in</button></form>'


class Shop(BaseHTTPRequestHandler):
    def says(self, status, kind, body, *more):
        self.send_response(status)
        for name, value in [("Content-Type", kind), ("Content-Length", str(len(body))), *more]:
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body.encode())

    def do_GET(self):
        is_in = "session=demo" in self.headers.get("Cookie", "")
        if self.path == "/":
            self.says(200, "text/html", "<h1>Shop</h1><p>You are signed in.</p>" if is_in else SIGN_IN)
        elif self.path == "/account":
            self.says(*((200, "application/json", json.dumps({"name": "Ana Torres", "orders": 2})) if is_in else (401, "application/json", json.dumps({"error": "Sign in first."}))))
        else:
            self.says(404, "text/plain", "not found")

    def do_POST(self):
        self.says(302, "text/plain", "", ("Location", "/"), ("Set-Cookie", "session=demo; Path=/; HttpOnly"))


ThreadingHTTPServer(("0.0.0.0", 8000), Shop).serve_forever()
