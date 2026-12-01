   
   
  
|  |  |  |  |  
| - | - | - | - |  
| **Solis** |  **Ko dara** |  **Cik aizņem** |  **Statuss** |  
| 1 |  Projekta pamats: datubāze, pasākumu saraksts |  \~30 min |  ✅ Gatavs |  
| 2 |  Pieteikšanās: forma, POST /api/events/\<id>/register, kļūdas ziņas (vietu nav, e-pasts jau pieteicies), apstiprinājums ekrānā |  \~1 h |  ✅ Gatavs |  
| 3 |  Pieteikuma atcelšana un "jau esi pieteicies" rādīšana (pārlūks atceras e-pastu) |  \~45 min |  ✅ Gatavs |  
| 4 |  Administratora pieslēgšanās (parole), pasākuma izveide, labošana, dzēšana |  \~1,5 h |  ✅ Gatavs |  
| 5 |  Administratoram: dalībnieku saraksts, pieteikuma dzēšana, kopējā statistika |  \~1 h |  ✅ Gatavs |  
| 6 |  Telefona skats, kļūdu pārbaude, datu aizsardzības paziņojums |  \~45 min |  ✅ Gatavs |  
|   |    |    |    |  
  
   
1. **Solis** —-Flask serveris, SQLite datubāze un lapa, kas parāda pasākumu sarakstu ar brīvo vietu skaitu  
pasakumi/  
├── app.py  
└── static/  
    ├── index.html  
    ├── style.css  
    └── app.js  
**Ko katrs fails dara**  
- app.py ir serveris. Tas izveido divas tabulas (events un registrations) un satur /api/events, kas atdod pasākumus ar aizņemto un brīvo vietu skaitu. Tabulā registrations ir noteikums, ka viens e-pasts var pieteikties uz vienu pasākumu tikai vienreiz.  
- index.html, style.css un app.js ir lapa, kas pasākumus iegūst no servera un parāda. escapeHtml() jau ir iekšā,.  
2. **Solis—**-Katram pasākumam tagad ir pieteikšanās forma ar vārdu un e-pastu, un serveris pieteikumu saglabā vai atsaka ar saprotamu ziņu.  
**Kā tas darbojas**  
- **Pieteikšanās:** forma nosūta datus uz POST /api/events/\<id>/register. Pēc sekmīga pieteikuma zem pasākuma parādās zaļš apstiprinājums, un brīvo vietu skaits samazinās.  
- **Kļūdu ziņas:** serveris pārbauda vārdu (nedrīkst būt tukšs), e-pastu (jābūt derīgam), to, vai pasākums eksistē, un to, vai šis e-pasts jau nav pieteicies. Katrai kļūdai ir sava ziņa sarkanā laukā, piemēram, "Šis e-pasts jau ir pieteicies uz šo pasākumu."  
- **Vietu beigas:** kad vietu vairs nav, forma pazūd un redzams "Vietu vairs nav". Ja divi cilvēki vienlaikus mēģina aizņemt pēdējo vietu, tikai viens tiks pieteikts, jo vietu pārbaude un pieteikuma saglabāšana notiek vienā SQL darbībā.  
- **E-pasta lielie burti:** Anna@x.lv un anna@x.lv tiek uzskatīti par vienu un to pašu, tāpēc dublēt pieteikumu nevarēs.  
3. **Solis—** Atcelšanas procedūra  
- **"Jau esi pieteicies":** pēc sekmīga pieteikuma pārlūks atceras tavu e-pastu, un pasākumam forma pazūd, parādās "✅ Tu esi pieteicies ar e-pastu ..." un poga **Atcelt pieteikumu**. Tas strādā arī pēc lapas atsvaidzināšanas.  
- **Atcelšana ar pogu:** pirms atcelšanas pārlūks pajautā apstiprinājumu. Pēc atcelšanas brīvo vietu skaits atkal palielinās un forma atgriežas.  
- **Atcelšana ar e-pastu:** zem formas ir izvēršams "Atcelt pieteikumu ar e-pastu" tiem, kas pieteikušies citā ierīcē vai pārlūkā.  
- **Serveris:** jauns POST /api/events/\<id>/cancel. Ja pieteikuma nav, parādās saprotama ziņa, un atceltais pieteikums pazūd arī pārlūka atmiņā.  
   
4. **Solis**   Administratora lapa ar pieslēgšanos, pasākumu izveidi, labošanu un dzēšanu.  
**Ko var darīt**  
- **Pieslēgšanās:** ievadi paroli, un serveris atceras, ka esi ielogojies (līdz serveris tiek pārstartēts vai tu nospied "Iziet"). Bez pieslēgšanās serveris visas administratora darbības noraida, tāpēc pasākumus nevar mainīt arī apejot lapu.  
- **Jauns pasākums:** nosaukums, apraksts, vieta, datums un laiks, vietu skaits.  
- **Labošana:** pogā "Labot" dati ielādējas formā. Vietu skaitu nevar samazināt zem jau pieteikušos skaita, un serveris par to paziņo.  
- **Dzēšana:** pirms dzēšanas pārlūks pajautā apstiprinājumu un norāda, cik pieteikumu tiks izdzēsti kopā ar pasākumu.  
Aptur serveri (Ctrl+C), palaid python app.py no mapes pasakumi un atver http://127.0.0.1:5000/admin. Uz publiskās lapas apakšā ir arī saite "Administrators".  
5. **Solis —** administratoram tagad ir statistika, dalībnieku saraksts un pieteikumu dzēšana.  
**Kas jauns**  
- **Statistika** panelī augšpusē: pasākumu skaits, pieteikumu skaits, dažādie e-pasti, brīvās vietas, aizpildījums procentos, pilnie pasākumi un populārākais pasākums.  
- **Dalībnieki:** katram pasākumam ir poga "Dalībnieki (N)", kas atver sarakstu ar vārdu, e-pastu un pieteikšanās laiku (rādīts  vietējā laikā). Sarakstu var paslēpt ar to pašu pogu.  
- **Pieteikuma dzēšana:** katram dalībniekam ir poga "Dzēst" ar apstiprinājumu. Pēc dzēšanas brīvo vietu skaits un statistika atjaunojas uzreiz, un cilvēks var pieteikties no jauna.  
- Serverī visi trīs jaunie pieprasījumi ir aizsargāti ar pieslēgšanos, tāpēc bez paroles dalībnieku datus redzēt nevar.  
- Uzlabojumi —Administratora lapa ik pēc 3 sekundēm klusi pārbauda serveri: pasākumus, statistiku un jau atvērtos dalībnieku sarakstus.  
- Ja dati ir mainījušies (kāds pieteicies, atcēlis pieteikumu vai pasākums mainīts), ekrāns atjaunojas pats: pieteikumu skaits, statistika un dalībnieku saraksts.  
- Ja nekas nav mainījies, ekrāns netiek pārzīmēts, tāpēc nekas nemirgo, un atvērtie saraksti un forma paliek tādi, kādi ir.  
- Kad pārslēdzies uz citu cilni, atjaunošana apstājas, un, atgriežoties, tā notiek uzreiz.  
   
6. **Solis —** Pārbaudīts EDGE F12 – developer mode  
Running on [http://127.0.0.1:5000](http://127.0.0.1:5000 "http://127.0.0.1:5000")  
Admin parole;  mainiParoli123  
