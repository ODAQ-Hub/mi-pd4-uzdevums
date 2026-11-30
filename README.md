# 📅 Pasākumu reģistrācija — mācību projekts

Pilna tīmekļa lietotne kursam **„Tīmekļa lietotnes izstrāde ar MI”** (6 h, iesācējiem).

Lietotājs redz pasākumu sarakstu un piesakās pasākumam. Administrators izveido, labo un dzēš pasākumus un redz dalībniekus.

| Slānis | Tehnoloģija | Mape |
|---|---|---|
| Lietotāja saskarne | HTML, CSS, JavaScript (bez ietvariem) | `frontend/` |
| Servera puse — 1. variants | Python + Flask + SQLite | `python-api/` |
| Servera puse — 2. variants | PHP + PDO + MySQL (vai SQLite) | `php-api/` |
| Datubāze | SQL shēmas, testa dati, vaicājumi | `database/` |
| REST API | Abām servera pusēm **identiski** galapunkti | — |

## Mapju struktūra

```
pasakumi/
├── README.md            ← šis fails
├── INSTALESANA.md       ← vides uzstādīšana (Python, XAMPP, VS Code)
├── SPECIFIKACIJA.md     ← lietotnes specifikācija (rakstīta ar MI palīdzību)
├── UZVEDNES.md          ← MI uzvedņu (promptu) bibliotēka
├── AGENTS.md            ← instrukcijas MI aģentam par šo projektu
├── frontend/            ← index.html, admin.html, css/, js/
├── database/            ← schema_sqlite.sql, schema_mysql.sql, seed.sql, vaicajumi.sql
├── python-api/          ← app.py, init_db.py, requirements.txt
├── php-api/             ← index.php, db.php, config.php, .htaccess
├── tests/               ← test_api.py (automātiski API testi)
├── piemeri/             ← mazi piemēri katrai tēmai
├── uzdevumi/            ← sākuma faili praktiskajiem uzdevumiem (ar TODO)
└── risinajumi/          ← uzdevumu risinājumi
```

## Palaišana — 1. variants: Python + SQLite

```bash
cd python-api
pip install -r requirements.txt      # Windows: py -m pip install -r requirements.txt
python app.py                        # Windows: py app.py
```

Atver: <http://localhost:5000/> (lietotāja lapa) un <http://localhost:5000/admin.html>.
Datubāze `database/pasakumi.db` izveidojas automātiski. Atjaunot sākuma datus: `python init_db.py`.

## Palaišana — 2. variants: PHP + MySQL (XAMPP)

1. Iekopē visu mapi `pasakumi` uz `C:\xampp\htdocs\` (macOS: `/Applications/XAMPP/htdocs/`).
2. XAMPP Control Panel → **Start** pie Apache un MySQL.
3. <http://localhost/phpmyadmin> → **Import** → `database/schema_mysql.sql`.
4. Kreisajā pusē izvēlies datubāzi **pasakumi** → **Import** → `database/seed.sql`.
5. Atver: <http://localhost/pasakumi/frontend/>

Frontend pats nosaka, kuru API izmantot (`frontend/js/config.js`).
Bez MySQL: `php-api/config.php` nomaini `'driver' => 'sqlite'`.

## REST API

| Metode | Ceļš | Apraksts | Atbildes kodi |
|---|---|---|---|
| GET | `/api/events?search=` | Visi pasākumi (+ `registered`, `free_seats`) | 200 |
| GET | `/api/events/{id}` | Viens pasākums | 200, 404 |
| POST | `/api/events` | Izveidot pasākumu | 201, 400 |
| PUT | `/api/events/{id}` | Labot pasākumu | 200, 400, 404 |
| DELETE | `/api/events/{id}` | Dzēst pasākumu (un tā pieteikumus) | 204, 404 |
| GET | `/api/events/{id}/registrations` | Pasākuma dalībnieki | 200, 404 |
| POST | `/api/events/{id}/registrations` | Pieteikties | 201, 400, 404, 409 |
| DELETE | `/api/registrations/{id}` | Dzēst pieteikumu | 204, 404 |
| GET | `/api/stats` | Statistika | 200 |

Kļūdas vienmēr formātā: `{"error": "Paskaidrojums latviski"}`.

## Testi

```bash
python tests/test_api.py http://localhost:5000/api
python tests/test_api.py http://localhost/pasakumi/php-api/index.php/api
```

## Ko šis projekts apzināti NEdara (nākamie soļi)

- Nav pieteikšanās (autentifikācijas) administrēšanas lapai — jebkurš var atvērt `admin.html`.
- Nav e-pasta apstiprinājuma pieteikumiem.
- Nav paredzēts publiskam serverim bez papildu drošības pasākumiem (HTTPS, `debug=False`, paroles).
