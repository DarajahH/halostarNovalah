"""
HaloStar - For Communication and More
A family website that lets family members build a calendar together and share events
(similar to TimeTree).

Functions:
1. User authentication and registration
2. Calendar creation (shared via invite code)
3. Event creation

Run:
    pip install flask
    python app.py        ->  http://127.0.0.1:5000
"""
import calendar as cal
import os
import secrets
import sqlite3
from datetime import date
from functools import wraps

from flask import (Flask, abort, flash, g, redirect, render_template, request,
                   session, url_for)
from jinja2 import DictLoader
from werkzeug.security import check_password_hash, generate_password_hash

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "change-me-before-deploying")
DB_PATH = os.path.join(os.path.dirname(__file__), "halostar.db")

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL, pw_hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS calendars (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL,
    invite_code TEXT UNIQUE NOT NULL, owner_id INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS members (
    calendar_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
    PRIMARY KEY (calendar_id, user_id));
CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY, calendar_id INTEGER NOT NULL, title TEXT NOT NULL,
    event_date TEXT NOT NULL, event_time TEXT, notes TEXT, created_by INTEGER NOT NULL);
"""


# ---------- database helpers ----------
def db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
    return g.db


@app.teardown_appcontext
def close_db(_):
    conn = g.pop("db", None)
    if conn:
        conn.close()


def init_db():
    with sqlite3.connect(DB_PATH) as conn:
        conn.executescript(SCHEMA)


# ---------- 1. authentication & registration ----------
def login_required(view):
    @wraps(view)
    def wrapped(*a, **kw):
        if "user_id" not in session:
            return redirect(url_for("login"))
        return view(*a, **kw)
    return wrapped


@app.route("/register", methods=["GET", "POST"])
def register():
    if request.method == "POST":
        name = request.form["name"].strip()
        email = request.form["email"].strip().lower()
        pw = request.form["password"]
        if not name or "@" not in email or len(pw) < 8:
            flash("Enter a name, a valid email, and a password of 8+ characters.")
        else:
            try:
                cur = db().execute(
                    "INSERT INTO users (name, email, pw_hash) VALUES (?,?,?)",
                    (name, email, generate_password_hash(pw)))
                db().commit()
                session["user_id"] = cur.lastrowid
                return redirect(url_for("home"))
            except sqlite3.IntegrityError:
                flash("That email is already registered.")
    return render_template("auth.html", mode="register")


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        user = db().execute("SELECT * FROM users WHERE email=?",
                            (request.form["email"].strip().lower(),)).fetchone()
        if user and check_password_hash(user["pw_hash"], request.form["password"]):
            session.clear()
            session["user_id"] = user["id"]
            return redirect(url_for("home"))
        flash("Incorrect email or password.")
    return render_template("auth.html", mode="login")


@app.route("/logout")
def logout():
    session.clear()
    return redirect(url_for("login"))


@app.context_processor
def inject_user():
    if "user_id" in session:
        return {"me": db().execute("SELECT * FROM users WHERE id=?",
                                   (session["user_id"],)).fetchone()}
    return {"me": None}


# ---------- 2. calendar creation ----------
@app.route("/")
@login_required
def home():
    calendars = db().execute(
        "SELECT c.* FROM calendars c JOIN members m ON m.calendar_id=c.id "
        "WHERE m.user_id=? ORDER BY c.name", (session["user_id"],)).fetchall()
    return render_template("home.html", calendars=calendars)


@app.route("/calendar/new", methods=["POST"])
@login_required
def create_calendar():
    name = request.form["name"].strip()
    if not name:
        flash("Give your calendar a name.")
        return redirect(url_for("home"))
    cur = db().execute(
        "INSERT INTO calendars (name, invite_code, owner_id) VALUES (?,?,?)",
        (name, secrets.token_urlsafe(6), session["user_id"]))
    db().execute("INSERT INTO members VALUES (?,?)", (cur.lastrowid, session["user_id"]))
    db().commit()
    return redirect(url_for("view_calendar", cal_id=cur.lastrowid))


@app.route("/calendar/join", methods=["POST"])
@login_required
def join_calendar():
    c = db().execute("SELECT id FROM calendars WHERE invite_code=?",
                     (request.form["code"].strip(),)).fetchone()
    if not c:
        flash("Invite code not found.")
        return redirect(url_for("home"))
    db().execute("INSERT OR IGNORE INTO members VALUES (?,?)", (c["id"], session["user_id"]))
    db().commit()
    return redirect(url_for("view_calendar", cal_id=c["id"]))


def get_calendar_or_404(cal_id):
    c = db().execute(
        "SELECT c.* FROM calendars c JOIN members m ON m.calendar_id=c.id "
        "WHERE c.id=? AND m.user_id=?", (cal_id, session["user_id"])).fetchone()
    if not c:
        abort(404)
    return c


@app.route("/calendar/<int:cal_id>")
@login_required
def view_calendar(cal_id):
    c = get_calendar_or_404(cal_id)
    today = date.today()
    try:
        year, month = map(int, request.args.get("month", today.strftime("%Y-%m")).split("-"))
        date(year, month, 1)
    except ValueError:
        year, month = today.year, today.month

    rows = db().execute(
        "SELECT e.*, u.name AS author FROM events e JOIN users u ON u.id=e.created_by "
        "WHERE e.calendar_id=? AND e.event_date LIKE ? "
        "ORDER BY e.event_date, e.event_time", (cal_id, f"{year:04d}-{month:02d}-%")).fetchall()
    by_day = {}
    for r in rows:
        by_day.setdefault(int(r["event_date"][-2:]), []).append(r)

    prev_y, prev_m = (year - 1, 12) if month == 1 else (year, month - 1)
    next_y, next_m = (year + 1, 1) if month == 12 else (year, month + 1)
    members = db().execute(
        "SELECT u.name FROM users u JOIN members m ON m.user_id=u.id "
        "WHERE m.calendar_id=?", (cal_id,)).fetchall()
    return render_template(
        "calendar.html", c=c, weeks=cal.Calendar(firstweekday=6).monthdayscalendar(year, month),
        by_day=by_day, title=f"{cal.month_name[month]} {year}", year=year, month=month,
        prev=f"{prev_y:04d}-{prev_m:02d}", next=f"{next_y:04d}-{next_m:02d}",
        today=today, members=members)


# ---------- 3. event creation ----------
@app.route("/calendar/<int:cal_id>/event/new", methods=["POST"])
@login_required
def create_event(cal_id):
    get_calendar_or_404(cal_id)
    title = request.form["title"].strip()
    try:
        d = date.fromisoformat(request.form["event_date"])
    except ValueError:
        flash("Please choose a valid date.")
        return redirect(url_for("view_calendar", cal_id=cal_id))
    if not title:
        flash("Events need a title.")
        return redirect(url_for("view_calendar", cal_id=cal_id, month=d.strftime("%Y-%m")))
    db().execute(
        "INSERT INTO events (calendar_id, title, event_date, event_time, notes, created_by) "
        "VALUES (?,?,?,?,?,?)",
        (cal_id, title, d.isoformat(), request.form.get("event_time") or None,
         request.form.get("notes", "").strip(), session["user_id"]))
    db().commit()
    return redirect(url_for("view_calendar", cal_id=cal_id, month=d.strftime("%Y-%m")))


# ---------- templates ----------
BASE = """<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>HaloStar</title>
<style>
:root{--bg:#f6f7fb;--card:#fff;--text:#1d2433;--muted:#6b7385;--accent:#5b5bd6;--line:#e3e6ef}
@media(prefers-color-scheme:dark){:root{--bg:#12141c;--card:#1b1e29;--text:#e8eaf2;--muted:#9aa1b5;--accent:#8b8bff;--line:#2c3040}}
*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:var(--bg);color:var(--text)}
header{display:flex;justify-content:space-between;align-items:center;padding:14px 20px;background:var(--card);border-bottom:1px solid var(--line)}
header a{color:var(--text);text-decoration:none}.brand{font-weight:700;font-size:1.2rem}.brand span{color:var(--accent)}
main{max-width:960px;margin:24px auto;padding:0 16px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:18px;margin-bottom:16px}
input,textarea{width:100%;padding:9px;margin:4px 0 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--text);font:inherit}
button,.btn{background:var(--accent);color:#fff;border:0;border-radius:8px;padding:9px 16px;cursor:pointer;text-decoration:none;font:inherit;display:inline-block}
.flash{background:#ffe9e9;color:#a02020;padding:10px 14px;border-radius:8px;margin-bottom:12px}
.muted{color:var(--muted);font-size:.9rem}
table{width:100%;border-collapse:collapse;table-layout:fixed}
th{font-size:.8rem;color:var(--muted);padding:6px}
td{border:1px solid var(--line);height:96px;vertical-align:top;padding:4px;font-size:.8rem;overflow:hidden}
td.today{background:rgba(91,91,214,.12)}.dn{font-weight:600}
.ev{background:var(--accent);color:#fff;border-radius:4px;padding:1px 5px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nav{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:16px}@media(max-width:640px){.grid2{grid-template-columns:1fr}td{height:70px}}
</style></head><body>
<header><a class="brand" href="/">Halo<span>Star</span></a>
<nav>{% if me %}<span class="muted">{{ me.name }}</span> &nbsp; <a href="{{ url_for('logout') }}">Log out</a>{% endif %}</nav></header>
<main>{% for m in get_flashed_messages() %}<div class="flash">{{ m }}</div>{% endfor %}{% block body %}{% endblock %}</main>
</body></html>"""

AUTH = """{% extends 'base.html' %}{% block body %}
<div class="card" style="max-width:400px;margin:40px auto">
<h2>{{ 'Create your family account' if mode=='register' else 'Welcome back' }}</h2>
<form method="post">
{% if mode=='register' %}<label>Name<input name="name" required></label>{% endif %}
<label>Email<input type="email" name="email" required></label>
<label>Password<input type="password" name="password" minlength="8" required></label>
<button>{{ 'Sign up' if mode=='register' else 'Log in' }}</button></form>
<p class="muted">{% if mode=='register' %}Already registered? <a href="{{ url_for('login') }}">Log in</a>
{% else %}New here? <a href="{{ url_for('register') }}">Create an account</a>{% endif %}</p></div>{% endblock %}"""

HOME = """{% extends 'base.html' %}{% block body %}
<h2>Your family calendars</h2>
{% for c in calendars %}<div class="card"><a href="{{ url_for('view_calendar', cal_id=c.id) }}"><b>{{ c.name }}</b></a></div>
{% else %}<p class="muted">No calendars yet. Create one or join with an invite code.</p>{% endfor %}
<div class="grid2">
<form class="card" method="post" action="{{ url_for('create_calendar') }}"><h3>Create a calendar</h3>
<input name="name" placeholder="e.g. The Smith Family" required><button>Create</button></form>
<form class="card" method="post" action="{{ url_for('join_calendar') }}"><h3>Join with a code</h3>
<input name="code" placeholder="Invite code" required><button>Join</button></form></div>{% endblock %}"""

CALENDAR = """{% extends 'base.html' %}{% block body %}
<h2>{{ c.name }}</h2>
<p class="muted">Invite code: <b>{{ c.invite_code }}</b> &middot; Members: {{ members|map(attribute='name')|join(', ') }}</p>
<div class="nav"><a class="btn" href="?month={{ prev }}">&larr;</a><b>{{ title }}</b><a class="btn" href="?month={{ next }}">&rarr;</a></div>
<table><tr>{% for d in ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'] %}<th>{{ d }}</th>{% endfor %}</tr>
{% for w in weeks %}<tr>{% for d in w %}
<td class="{{ 'today' if d and today.year==year and today.month==month and today.day==d }}">
{% if d %}<div class="dn">{{ d }}</div>
{% for e in by_day.get(d, []) %}<div class="ev" title="{{ e.notes }} ({{ e.author }})">{{ e.event_time or '' }} {{ e.title }}</div>{% endfor %}{% endif %}</td>
{% endfor %}</tr>{% endfor %}</table>
<form class="card" style="margin-top:16px" method="post" action="{{ url_for('create_event', cal_id=c.id) }}">
<h3>Add an event</h3>
<input name="title" placeholder="Event title" required>
<div class="grid2"><label>Date<input type="date" name="event_date" value="{{ today.isoformat() }}" required></label>
<label>Time (optional)<input type="time" name="event_time"></label></div>
<textarea name="notes" rows="2" placeholder="Notes (optional)"></textarea><button>Add event</button></form>
<a href="/">&larr; All calendars</a>{% endblock %}"""

app.jinja_loader = DictLoader(
    {"base.html": BASE, "auth.html": AUTH, "home.html": HOME, "calendar.html": CALENDAR})

init_db()

if __name__ == "__main__":
    app.run(debug=True)
