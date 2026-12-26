const express = require("express");
const { mazeNode } = require("@cantic/maze/node");

const app = express();
app.use(mazeNode()); // Cantic Maze: must stay first

const isIn = (req) => (req.headers.cookie ?? "").includes("session=demo");
app.get("/", (req, res) => res.send(isIn(req) ? "<h1>Shop</h1><p>You are signed in.</p>" : '<h1>Shop</h1><form method="post" action="/login"><button>Sign in</button></form>'));
app.post("/login", (_req, res) => res.cookie("session", "demo", { httpOnly: true }).redirect("/"));
app.get("/account", (req, res) => (isIn(req) ? res.json({ name: "Ana Torres", orders: 2 }) : res.status(401).json({ error: "Sign in first." })));

app.listen(8000);
