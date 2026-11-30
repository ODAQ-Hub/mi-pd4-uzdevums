# MI uzvedņu (promptu) bibliotēka

Uzvednes der jebkuram MI rīkam: ChatGPT, Claude, Gemini, Copilot Chat, Cursor, Claude Code u. c.
Kvadrātiekavās `[...]` ieraksti savu saturu.

---

## 0. Labas uzvednes uzbūve — formula **K-U-I-F-P**

| Daļa | Jautājums | Piemērs |
|---|---|---|
| **K**onteksts | Kas es esmu, kāds ir projekts? | „Esmu iesācējs. Veidoju pasākumu reģistrācijas lietotni ar Flask un SQLite.” |
| **U**zdevums | Ko tieši izdarīt? | „Uzraksti galapunktu POST /api/events/<id>/registrations.” |
| **I**erobežojumi | Ko drīkst / nedrīkst? | „Bez papildu bibliotēkām. SQL tikai ar parametriem.” |
| **F**ormāts | Kādā veidā atbildēt? | „Pilns funkcijas kods + 3 teikumu paskaidrojums.” |
| **P**ārbaude | Kā zināsim, ka strādā? | „Pievieno curl komandu, ar ko notestēt, un sagaidāmo atbildi.” |

❌ Slikti: *„uztaisi man mājaslapu ar datubāzi”*
✅ Labi: *„Esmu iesācējs… [K]. Izveido… [U]. Neizmanto… [I]. Atbildi ar… [F]. Pievieno testu… [P].”*

---

## 1. No idejas līdz specifikācijai

```text
Esmu iesācējs. Man ir ideja tīmekļa lietotnei: Izveidot tīmekļa lietotni kurā lietotāji var pieteikties uz manis piedāvātajiem pasākumiem . Pirms raksti kodu, uzdod man 5–8 precizējošus jautājumus par lietotājiem,
funkcijām un ierobežojumiem. Jautā pa vienam blokam.
```

```text
Balstoties uz manām atbildēm, sagatavo specifikāciju Markdown formātā ar sadaļām:
ideja, lomas, lietotāju stāsti, biznesa noteikumi, datu modelis (tabulas un kolonnas),
lapas, REST API galapunkti (metode, ceļš, atbildes kodi), ārpus apjoma, pieņemšanas kritēriji.
Lietotne domāta iesācēja mācībām — turi to vienkāršu (MVP).
```

```text
Pārskati šo specifikāciju kā pieredzējis izstrādātājs. Kas ir neskaidrs vai pretrunīgs?
Kādi robežgadījumi nav aprakstīti? Atbildi saraksta veidā, neraksti kodu.
[ielīmē specifikāciju]
```

## 2. Plāns

```text
Šeit ir specifikācija: [ielīmē]. Sastādi izstrādes plānu 6–10 mazos soļos.
Katram solim: ko izveidot, kurus failus, kā pārbaudīt, ka strādā.
Sāc ar datubāzi, tad API, tad frontend.
```

## 3. Datubāze

```text
Uzraksti SQLite shēmu tabulām events un registrations pēc šīs specifikācijas: [ielīmē datu modeli].
Pievieno PRIMARY KEY, FOREIGN KEY ar ON DELETE CASCADE, UNIQUE(event_id, email), CHECK(capacity > 0).
Komentē katru kolonnu latviski. Pēc tam uzraksti to pašu MySQL versijā un uzskaiti atšķirības.
```

```text
Uzraksti 5 testa ierakstus tabulai events (latviski, reālistiski, dažādās Latvijas pilsētās)
un 10 pieteikumus. Vienam pasākumam jābūt pilnam, vienam — pagātnē.
```

```text
Paskaidro šo SQL vaicājumu rindu pa rindai, kā iesācējam: [vaicājums]
```

## 4. REST API

```text
Konteksts: Flask + sqlite3 (bez ORM), iesācēju projekts. Shēma: [ielīmē].
Uzraksti galapunktu POST /api/events/<id>/registrations, kas:
- atgriež 404, ja pasākuma nav;
- 400, ja vārds < 2 simboli vai e-pasts nederīgs;
- 409, ja vietu nav vai e-pasts jau pieteikts;
- 201 un izveidoto ierakstu JSON, ja viss kārtībā.
Kļūdas formātā {"error": "teksts latviski"}. SQL tikai ar parametriem.
Beigās dod 3 curl komandas testēšanai.
```

```text
Šeit ir mans Flask API: [ielīmē]. Pārraksti to PHP ar PDO tā, lai galapunkti, JSON formāts
un atbildes kodi būtu IDENTISKI. Viens fails index.php, bez ietvariem. Datubāze MySQL (XAMPP).
```

## 5. Frontend

```text
Izveido index.html ar semantisku HTML (header, main, section, article, footer):
pasākumu kartīšu režģis un pieteikšanās forma <dialog> logā (vārds, e-pasts).
Bez CSS ietvariem. Pēc tam atsevišķi style.css ar CSS Grid un mobilo versiju.
```

```text
Uzraksti JavaScript, kas ar fetch() ielādē GET /api/events un no katra objekta izveido kartīti.
Lietotāja tekstu ievieto droši (bez XSS). Paskaidro, kas ir async/await.
```

## 6. Kļūdu labošana (debugging)

```text
Mans kods: [ielīmē]. Ko es daru: [darbības]. Ko sagaidu: [...]. Kas notiek: [...].
Pilna kļūdas ziņa: [ielīmē no termināļa / pārlūka konsoles F12].
Neraksti visu kodu no jauna — atrodi cēloni un parādi minimālo labojumu.
```

## 7. Koda pārskatīšana (code review)

```text
Pārskati šo kodu kā pieredzējis kolēģis. Pārbaudi: drošību (SQL injekcija, XSS),
kļūdu apstrādi, robežgadījumus, lasāmību. Sakārto atradumus pēc svarīguma.
[ielīmē kodu]
```

## 8. Testi

```text
Uzraksti Python skriptu (tikai standarta bibliotēka, urllib), kas notestē visus šos
galapunktus, ieskaitot kļūdu gadījumus (400, 404, 409): [ielīmē API tabulu].
```

## 9. Skaidrošana un mācīšanās

```text
Paskaidro [jēdziens, piem. "REST API"] iesācējam: vienkāršs salīdzinājums no ikdienas,
tad mazs koda piemērs, tad 3 jautājumi, ar kuriem es varu pārbaudīt, vai sapratu.
```

```text
Es pats uzrakstīju šo kodu: [kods]. Nesaki atbildi uzreiz — dod man mājienu, kur ir kļūda.
```

## 10. Darbs ar aģentu (rīki, kas paši maina failus)

```text
Izlasi AGENTS.md un SPECIFIKACIJA.md. Pievieno pasākumiem kategoriju (lauks category:
"Izglītība", "Kultūra", "Sports", "Cits"). Vispirms parādi plānu — kurus failus mainīsi —
un pagaidi manu apstiprinājumu. Pēc izmaiņām palaid tests/test_api.py un parādi rezultātu.
```

**Aģenta darba noteikumi, ko vērts atcerēties:**
1. Mazi soļi — viena funkcija vienā reizē.
2. Vispirms plāns, tad kods.
3. Pēc katra soļa — palaid un pārbaudi pats.
4. Saglabā darba versiju (Git commit vai mapes kopija) pirms lielām izmaiņām.
5. Nekad nedod MI paroles, API atslēgas vai citu cilvēku personas datus.
6. Ja nesaproti kodu — palūdz paskaidrot. Nepieņem kodu, ko nesaproti.
