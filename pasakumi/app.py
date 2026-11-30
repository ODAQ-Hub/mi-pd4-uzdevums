import sqlite3
from flask import Flask, jsonify, g, request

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


@app.route("/api/events/<int:event_id>/register", methods=["POST"])
def register(event_id):
    """Piesaka cilvēku pasākumam (vārds + e-pasts)."""
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()

    # 1) Pārbaudām ievadītos datus
    if not name or len(name) > 100:
        return jsonify(error="Lūdzu, ievadi savu vārdu (līdz 100 rakstzīmēm)."), 400
    if "@" not in email or "." not in email or len(email) > 150:
        return jsonify(error="Lūdzu, ievadi derīgu e-pasta adresi."), 400

    db = get_db()

    # 2) Vai pasākums eksistē?
    event = db.execute("SELECT id, title FROM events WHERE id = ?", (event_id,)).fetchone()
    if event is None:
        return jsonify(error="Šāds pasākums netika atrasts."), 404

    # 3) Vai šis e-pasts jau ir pieteicies?
    already = db.execute(
        "SELECT 1 FROM registrations WHERE event_id = ? AND email = ?",
        (event_id, email),
    ).fetchone()
    if already:
        return jsonify(error="Šis e-pasts jau ir pieteicies uz šo pasākumu."), 409

    # 4) Pieteikums tiek pievienots tikai tad, ja vēl ir brīvas vietas.
    #    Tas notiek vienā SQL darbībā, lai divi cilvēki vienlaikus
    #    nevarētu aizņemt pēdējo vietu.
    cursor = db.execute(
        """
        INSERT INTO registrations (event_id, name, email)
        SELECT ?, ?, ?
        WHERE (SELECT COUNT(*) FROM registrations WHERE event_id = ?)
              < (SELECT capacity FROM events WHERE id = ?)
        """,
        (event_id, name, email, event_id, event_id),
    )
    db.commit()

    if cursor.rowcount == 0:
        return jsonify(error="Diemžēl vietu vairs nav."), 409

    return jsonify(message=f"Tu esi veiksmīgi pieteicies pasākumam “{event['title']}”!"), 201


@app.route("/api/events/<int:event_id>/cancel", methods=["POST"])
def cancel(event_id):
    """Atceļ pieteikumu pēc e-pasta adreses."""
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip().lower()

    if not email:
        return jsonify(error="Lūdzu, ievadi e-pasta adresi."), 400

    db = get_db()
    cursor = db.execute(
        "DELETE FROM registrations WHERE event_id = ? AND email = ?",
        (event_id, email),
    )
    db.commit()

    if cursor.rowcount == 0:
        return jsonify(error="Pieteikums ar šo e-pastu netika atrasts."), 404

    return jsonify(message="Tavs pieteikums ir atcelts."), 200


@app.route("/")
def index():
    return app.send_static_file("index.html")


if __name__ == "__main__":
    init_db()
    app.run(debug=True)
