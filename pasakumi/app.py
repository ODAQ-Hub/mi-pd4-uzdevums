import os
import re
import hmac
import time
import sqlite3
from datetime import datetime
from functools import wraps
from flask import Flask, jsonify, g, request, session

app = Flask(__name__, static_folder="static", static_url_path="")
DATABASE = "pasakumi.db"

# Administratora parole. NOMAINI uz savu paroli, pirms rādi lietotni citiem!
ADMIN_PASSWORD = "mainiParoli123"

# Slepenā atslēga, ar kuru Flask paraksta "sesijas" sīkdatni (atceras, ka esi ielogojies).
# Katrā servera palaišanā tā ir jauna, tāpēc pēc pārstartēšanas jāielogojas no jauna.
app.secret_key = os.urandom(24)
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024  # pieprasījums nedrīkst būt lielāks par 16 KB

# Vienkārša e-pasta pārbaude: kaut kas @ kaut kas . kaut kas (bez atstarpēm)
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


# ---------- Datubāze ----------
def get_db():
    """Atver savienojumu ar datubāzi (viens uz katru pieprasījumu)."""
    if "db" not in g:
        g.db = sqlite3.connect(DATABASE)
        g.db.row_factory = sqlite3.Row  # rindas var lasīt pēc kolonnas nosaukuma
        g.db.execute("PRAGMA foreign_keys = ON")  # lai dzēšot pasākumu, dzēstos arī tā pieteikumi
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


def get_json_dict():
    """Droši nolasa JSON no pieprasījuma. Ja tas nav derīgs vārdnīcas veida JSON, atgriež {}."""
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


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
    data = get_json_dict()
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()

    # 1) Pārbaudām ievadītos datus
    if not name or len(name) > 100:
        return jsonify(error="Lūdzu, ievadi savu vārdu (līdz 100 rakstzīmēm)."), 400
    if not EMAIL_RE.match(email) or len(email) > 150:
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
    try:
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
    except sqlite3.IntegrityError:
        # Divi vienādi pieteikumi vienlaikus: otrais tiek noraidīts
        return jsonify(error="Šis e-pasts jau ir pieteicies uz šo pasākumu."), 409

    if cursor.rowcount == 0:
        return jsonify(error="Diemžēl vietu vairs nav."), 409

    return jsonify(message=f"Tu esi veiksmīgi pieteicies pasākumam “{event['title']}”!"), 201


@app.route("/api/events/<int:event_id>/cancel", methods=["POST"])
def cancel(event_id):
    """Atceļ pieteikumu pēc e-pasta adreses."""
    data = get_json_dict()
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


# ---------- Administratora daļa ----------
def admin_required(view):
    """Aizsargā maršrutu: ļauj tikai ielogotam administratoram."""
    @wraps(view)
    def wrapper(*args, **kwargs):
        if not session.get("admin"):
            return jsonify(error="Nepieciešama administratora pieslēgšanās."), 401
        return view(*args, **kwargs)
    return wrapper


def validate_event(data):
    """Pārbauda pasākuma datus. Atgriež (tīri_dati, kļūdas_ziņa)."""
    title = str(data.get("title", "")).strip()
    description = str(data.get("description", "")).strip()
    location = str(data.get("location", "")).strip()
    raw_date = str(data.get("event_date", "")).strip().replace("T", " ")

    if not title or len(title) > 150:
        return None, "Nosaukums ir obligāts (līdz 150 rakstzīmēm)."
    if not description or len(description) > 2000:
        return None, "Apraksts ir obligāts (līdz 2000 rakstzīmēm)."
    if not location or len(location) > 150:
        return None, "Vieta ir obligāta (līdz 150 rakstzīmēm)."
    try:
        datetime.strptime(raw_date, "%Y-%m-%d %H:%M")
    except ValueError:
        return None, "Lūdzu, norādi derīgu datumu un laiku."
    try:
        capacity = int(data.get("capacity"))
    except (TypeError, ValueError):
        return None, "Vietu skaitam jābūt veselam skaitlim."
    if capacity < 1 or capacity > 10000:
        return None, "Vietu skaitam jābūt no 1 līdz 10000."

    return {"title": title, "description": description, "location": location,
            "event_date": raw_date, "capacity": capacity}, None


@app.route("/api/admin/login", methods=["POST"])
def admin_login():
    data = get_json_dict()
    password = str(data.get("password", ""))
    # compare_digest salīdzina drošā veidā (bez laika noplūdes)
    if hmac.compare_digest(password.encode(), ADMIN_PASSWORD.encode()):
        session["admin"] = True
        return jsonify(message="Pieslēgšanās sekmīga.")
    time.sleep(0.5)  # nedaudz palēnina paroles minēšanu
    return jsonify(error="Nepareiza parole."), 401


@app.route("/api/admin/logout", methods=["POST"])
def admin_logout():
    session.pop("admin", None)
    return jsonify(message="Tu esi izgājis.")


@app.route("/api/admin/status")
def admin_status():
    return jsonify(logged_in=bool(session.get("admin")))


@app.route("/api/admin/events", methods=["POST"])
@admin_required
def admin_create_event():
    event, error = validate_event(get_json_dict())
    if error:
        return jsonify(error=error), 400
    db = get_db()
    cursor = db.execute(
        "INSERT INTO events (title, description, location, event_date, capacity) "
        "VALUES (?, ?, ?, ?, ?)",
        (event["title"], event["description"], event["location"],
         event["event_date"], event["capacity"]),
    )
    db.commit()
    return jsonify(message="Pasākums izveidots.", id=cursor.lastrowid), 201


@app.route("/api/admin/events/<int:event_id>", methods=["PUT"])
@admin_required
def admin_update_event(event_id):
    event, error = validate_event(get_json_dict())
    if error:
        return jsonify(error=error), 400
    db = get_db()
    if db.execute("SELECT 1 FROM events WHERE id = ?", (event_id,)).fetchone() is None:
        return jsonify(error="Pasākums netika atrasts."), 404

    taken = db.execute(
        "SELECT COUNT(*) FROM registrations WHERE event_id = ?", (event_id,)
    ).fetchone()[0]
    if event["capacity"] < taken:
        return jsonify(error=f"Vietu skaits nevar būt mazāks par jau pieteikušos skaitu ({taken})."), 400

    db.execute(
        "UPDATE events SET title = ?, description = ?, location = ?, "
        "event_date = ?, capacity = ? WHERE id = ?",
        (event["title"], event["description"], event["location"],
         event["event_date"], event["capacity"], event_id),
    )
    db.commit()
    return jsonify(message="Pasākums saglabāts.")


@app.route("/api/admin/events/<int:event_id>", methods=["DELETE"])
@admin_required
def admin_delete_event(event_id):
    db = get_db()
    db.execute("DELETE FROM registrations WHERE event_id = ?", (event_id,))
    cursor = db.execute("DELETE FROM events WHERE id = ?", (event_id,))
    db.commit()
    if cursor.rowcount == 0:
        return jsonify(error="Pasākums netika atrasts."), 404
    return jsonify(message="Pasākums izdzēsts.")


@app.route("/api/admin/events/<int:event_id>/registrations")
@admin_required
def admin_list_registrations(event_id):
    """Pasākuma dalībnieku saraksts."""
    db = get_db()
    if db.execute("SELECT 1 FROM events WHERE id = ?", (event_id,)).fetchone() is None:
        return jsonify(error="Pasākums netika atrasts."), 404
    rows = db.execute(
        "SELECT id, name, email, created_at FROM registrations "
        "WHERE event_id = ? ORDER BY created_at, id",
        (event_id,),
    ).fetchall()
    return jsonify([dict(row) for row in rows])


@app.route("/api/admin/registrations/<int:registration_id>", methods=["DELETE"])
@admin_required
def admin_delete_registration(registration_id):
    """Izdzēš vienu pieteikumu."""
    db = get_db()
    cursor = db.execute("DELETE FROM registrations WHERE id = ?", (registration_id,))
    db.commit()
    if cursor.rowcount == 0:
        return jsonify(error="Pieteikums netika atrasts."), 404
    return jsonify(message="Pieteikums izdzēsts.")


@app.route("/api/admin/stats")
@admin_required
def admin_stats():
    """Kopējā statistika."""
    db = get_db()
    events_count = db.execute("SELECT COUNT(*) FROM events").fetchone()[0]
    capacity = db.execute("SELECT COALESCE(SUM(capacity), 0) FROM events").fetchone()[0]
    registrations = db.execute("SELECT COUNT(*) FROM registrations").fetchone()[0]
    unique_people = db.execute("SELECT COUNT(DISTINCT email) FROM registrations").fetchone()[0]

    full_events = db.execute("""
        SELECT COUNT(*) FROM (
            SELECT e.id FROM events e
            LEFT JOIN registrations r ON r.event_id = e.id
            GROUP BY e.id
            HAVING COUNT(r.id) >= e.capacity
        )
    """).fetchone()[0]

    popular = db.execute("""
        SELECT e.title, COUNT(r.id) AS taken
        FROM events e
        LEFT JOIN registrations r ON r.event_id = e.id
        GROUP BY e.id
        ORDER BY taken DESC, e.event_date
        LIMIT 1
    """).fetchone()

    return jsonify(
        events=events_count,
        registrations=registrations,
        unique_people=unique_people,
        free=max(capacity - registrations, 0),
        fill_percent=round(registrations / capacity * 100) if capacity else 0,
        full_events=full_events,
        popular=({"title": popular["title"], "taken": popular["taken"]}
                 if popular and popular["taken"] > 0 else None),
    )


@app.errorhandler(404)
@app.errorhandler(405)
@app.errorhandler(413)
def client_error(error):
    """Saprotamas kļūdu ziņas (API atbildes vienmēr JSON formātā)."""
    messages = {
        404: "Pieprasītais resurss netika atrasts.",
        405: "Šī darbība šeit nav atļauta.",
        413: "Nosūtītie dati ir pārāk lieli.",
    }
    message = messages.get(error.code, "Kļūda pieprasījumā.")
    if request.path.startswith("/api/"):
        return jsonify(error=message), error.code
    return message, error.code


@app.errorhandler(500)
def server_error(error):
    if request.path.startswith("/api/"):
        return jsonify(error="Servera kļūda. Mēģini vēlreiz vēlāk."), 500
    return "Servera kļūda.", 500


@app.route("/privatums")
def privacy_page():
    return app.send_static_file("privacy.html")


@app.route("/admin")
def admin_page():
    return app.send_static_file("admin.html")


@app.route("/")
def index():
    return app.send_static_file("index.html")


if __name__ == "__main__":
    init_db()
    app.run(debug=True)
