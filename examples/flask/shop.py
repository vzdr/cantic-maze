from flask import Flask, redirect, request

app = Flask(__name__)


def is_in():
    return request.cookies.get("session") == "demo"


@app.get("/")
def home():
    return "<h1>Shop</h1><p>You are signed in.</p>" if is_in() else '<h1>Shop</h1><form method="post" action="/login"><button>Sign in</button></form>'


@app.post("/login")
def login():
    answer = redirect("/")
    answer.set_cookie("session", "demo", httponly=True)
    return answer


@app.get("/account")
def account():
    return {"name": "Ana Torres", "orders": 2} if is_in() else ({"error": "Sign in first."}, 401)
