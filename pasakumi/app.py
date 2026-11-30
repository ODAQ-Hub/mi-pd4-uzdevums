import sqlite3
from flask import Flask, jsonify, g

app = Flask(__name__, static_folder="static", static_url_path="")
DATABASE = "pasakumi.db"


# ---------- Datubāze ----------
def get_db():
    """Atver savienojumu ar datubāzi (viens uz katru pieprasījumu)."""
    if "db" not in g:
        g.db = sqlite3.connect(DATABASE)
        g.db.row_factory = sqlite3.Row  # rindas var lasīt pēc kolonnas nosaukuma
    return g.db


@app.teardown_appcontext
def close_db(error):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db():
    """Izveido tabulas, ja to vēl nav, un ieliek dažus testa pasākumus."""
    db = sqlite3.connect(DATABASE)
    db.executescript("""
        CREATE TABLE IF NOT EXISTS events (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            title       TEXT    NOT NULL,
            description TEXT    NOT NULL,
            location    TEXT    NOT NULL,
            event_date  TEXT    NOT NULL,
            capacity    INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS registrations (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id   INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
            name       TEXT    NOT NULL,
            email      TEXT    NOT NULL,
            created_at TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (event_id, email)
        );
    """)
    if db.execute("SELECT COUNT(*) FROM events").fetchone()[0] == 0:
        db.executemany(
            "INSERT INTO events (title, description, location, event_date, capacity) "
            "VALUES (?, ?, ?, ?, ?)",
            [
                ("Programmēšanas darbnīca", "Pirmie soļi tīmekļa lietotņu veidošanā.",
                 "Rīga, Brīvības iela 1", "2026-12-15 18:00", 20),
                ("Tikšanās ar uzņēmējiem", "Neformāla diskusija un tīklošanās.",
                 "Rīga, Kalpaka bulvāris 2", "2026-12-20 17:30", 50),
            ],
        )
    db.commit()
    db.close()


# ---------- API ----------
@app.route("/api/events")
def list_events():
    """Atgriež visus pasākumus ar aizņemto un brīvo vietu skaitu."""
    rows = get_db().execute("""
        SELECT e.id, e.title, e.description, e.location, e.event_date, e.capacity,
               COUNT(r.id) AS taken
        FROM events e
        LEFT JOIN registrations r ON r.event_id = e.id
        GROUP BY e.id
        ORDER BY e.event_date
    """).fetchall()
    events = []
    for row in rows:
        event = dict(row)
        event["free"] = event["capacity"] - event["taken"]
        events.append(event)
    return jsonify(events)


@app.route("/")
def index():
    return app.send_static_file("index.html")


if __name__ == "__main__":
    init_db()
    app.run(debug=True)
