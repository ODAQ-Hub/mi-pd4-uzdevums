// Pasargā no XSS: teksts tiek ievietots kā teksts, nevis kā HTML.
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

let events = [];       // pasākumu saraksts (lai varētu atrast pasākumu pēc id)
let editingId = null;  // kuru pasākumu pašlaik labo (null = veido jaunu)
const openParticipants = new Set(); // pasākumi, kuriem ir atvērts dalībnieku saraksts

const $ = (id) => document.getElementById(id);

// Vienkāršs palīgs pieprasījumiem uz serveri
async function api(method, url, body) {
  const options = { method, headers: {} };
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch(url, options);
  } catch (err) {
    // Serveris nav sasniedzams (izslēgts vai nav tīkla)
    return { ok: false, status: 0, data: { error: "Nav savienojuma ar serveri. Mēģini vēlreiz." } };
  }
  let data = {};
  try { data = await response.json(); } catch (err) { /* nav JSON */ }
  return { ok: response.ok, status: response.status, data };
}

function showMessage(element, text, ok) {
  element.textContent = text;
  element.className = "notice " + (ok ? "ok" : "error");
  element.hidden = false;
}

// ---------- Skati ----------
function showLogin() {
  $("panel").hidden = true;
  $("login-section").hidden = false;
}

async function showPanel() {
  $("login-section").hidden = true;
  $("panel").hidden = false;
  await loadEvents();
}

// ---------- Attēlošana ----------
function renderStats(s) {
  const popular = s.popular
    ? `${escapeHtml(s.popular.title)} (${s.popular.taken})`
    : "—";
  $("stats").innerHTML = `
    <div class="stat"><span class="stat-value">${s.events}</span><span class="stat-label">Pasākumi</span></div>
    <div class="stat"><span class="stat-value">${s.registrations}</span><span class="stat-label">Pieteikumi</span></div>
    <div class="stat"><span class="stat-value">${s.unique_people}</span><span class="stat-label">Dažādi e-pasti</span></div>
    <div class="stat"><span class="stat-value">${s.free}</span><span class="stat-label">Brīvās vietas</span></div>
    <div class="stat"><span class="stat-value">${s.fill_percent}%</span><span class="stat-label">Aizpildījums</span></div>
    <div class="stat"><span class="stat-value">${s.full_events}</span><span class="stat-label">Pilni pasākumi</span></div>
    <div class="stat stat-wide"><span class="stat-value stat-small">${popular}</span><span class="stat-label">Populārākais pasākums</span></div>
  `;
}

function renderEvents() {
  const container = $("admin-events");
  if (events.length === 0) {
    container.textContent = "Pasākumu vēl nav.";
    return;
  }
  container.innerHTML = events.map(e => `
    <article class="event">
      <h3>${escapeHtml(e.title)}</h3>
      <p class="meta">📅 ${escapeHtml(e.event_date)} &nbsp; 📍 ${escapeHtml(e.location)}</p>
      <p class="meta">Pieteikušies: <strong>${e.taken}</strong> no ${e.capacity}</p>
      <div class="actions">
        <button type="button" class="participants-btn secondary-btn" data-id="${e.id}">
          ${openParticipants.has(e.id) ? "Paslēpt dalībniekus" : "Dalībnieki (" + e.taken + ")"}
        </button>
        <button type="button" class="edit-btn secondary-btn" data-id="${e.id}">Labot</button>
        <button type="button" class="delete-btn cancel-btn" data-id="${e.id}">Dzēst</button>
      </div>
      <div class="participants" id="participants-${e.id}" ${openParticipants.has(e.id) ? "" : "hidden"}></div>
    </article>
  `).join("");
}

// Datubāzē laiks glabājas UTC; šeit to parāda tavā vietējā laikā.
function formatTime(utcText) {
  const date = new Date(utcText.replace(" ", "T") + "Z");
  return isNaN(date) ? utcText : date.toLocaleString("lv-LV", { dateStyle: "short", timeStyle: "short" });
}

function renderParticipants(eventId, result) {
  const box = $("participants-" + eventId);
  if (!box) return;
  if (!result.ok) {
    box.textContent = result.data.error || "Neizdevās ielādēt dalībniekus.";
    return;
  }
  if (result.data.length === 0) {
    box.textContent = "Neviens vēl nav pieteicies.";
    return;
  }
  box.innerHTML = result.data.map(r => `
    <div class="participant">
      <div class="participant-info">
        <strong>${escapeHtml(r.name)}</strong><br>
        <span class="meta">${escapeHtml(r.email)} · ${escapeHtml(formatTime(r.created_at))}</span>
      </div>
      <button type="button" class="reg-delete-btn cancel-btn" data-regid="${r.id}"
              data-label="${escapeHtml(r.name)}">Dzēst</button>
    </div>
  `).join("");
}

// ---------- Datu ielāde un automātiska atjaunošana ----------
let lastSnapshot = "";   // pēdējie rādītie dati (lai nesamainītu ekrānu bez vajadzības)
let refreshing = false;  // lai divi atjauninājumi nenotiktu vienlaikus

// Ielādē visu vajadzīgo no servera. Ekrānu pārzīmē tikai tad, ja dati ir mainījušies
// (vai ja force = true, piemēram, pēc pašu veiktas darbības).
async function refresh(force = false) {
  if (refreshing) return;
  refreshing = true;
  try {
    const eventsResult = await api("GET", "/api/events");
    if (!eventsResult.ok) return; // serveris īslaicīgi nav pieejams
    const newEvents = eventsResult.data;

    const statsResult = await api("GET", "/api/admin/stats");
    if (handleUnauthorized(statsResult)) return;

    // Atvērto dalībnieku sarakstu dati
    const participants = {};
    for (const id of [...openParticipants]) {
      if (!newEvents.some(e => e.id === id)) {
        openParticipants.delete(id); // pasākums vairs neeksistē
        continue;
      }
      const result = await api("GET", `/api/admin/events/${id}/registrations`);
      if (handleUnauthorized(result)) return;
      participants[id] = result;
    }

    const snapshot = JSON.stringify([newEvents, statsResult.data, participants, [...openParticipants]]);
    if (!force && snapshot === lastSnapshot) return; // nekas nav mainījies
    lastSnapshot = snapshot;

    events = newEvents;
    renderEvents();
    renderStats(statsResult.data);
    for (const id of Object.keys(participants)) {
      renderParticipants(Number(id), participants[id]);
    }
  } finally {
    refreshing = false;
  }
}

// Pēc pašu veiktām darbībām vienmēr pārzīmējam ekrānu
async function loadEvents() {
  await refresh(true);
}

// Ik pēc 3 sekundēm pārbauda, vai serverī nav jaunu datu
const REFRESH_INTERVAL_MS = 3000;
setInterval(async () => {
  if (document.hidden || $("panel").hidden) return; // nav vajadzības, ja lapa nav redzama
  try {
    await refresh(false);
  } catch (err) { /* serveris īslaicīgi nav pieejams, mēģināsim nākamreiz */ }
}, REFRESH_INTERVAL_MS);

// Kad atgriežas uz šo cilni, atjauno uzreiz
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !$("panel").hidden) {
    refresh(false).catch(() => {});
  }
});

// ---------- Forma ----------
function resetForm() {
  editingId = null;
  $("event-form").reset();
  $("form-title").textContent = "Jauns pasākums";
  $("cancel-edit-btn").hidden = true;
}

function startEdit(id) {
  const e = events.find(ev => ev.id === id);
  if (!e) return;
  editingId = id;
  $("f-title").value = e.title;
  $("f-description").value = e.description;
  $("f-location").value = e.location;
  $("f-date").value = e.event_date.replace(" ", "T");
  $("f-capacity").value = e.capacity;
  $("form-title").textContent = "Labot pasākumu";
  $("cancel-edit-btn").hidden = false;
  $("form-msg").hidden = true;
  $("event-form").scrollIntoView({ behavior: "smooth" });
}

// Ja serveris saka "nav ielogojies" (401), rādām pieslēgšanās skatu
function handleUnauthorized(result) {
  if (result.status === 401) {
    showLogin();
    return true;
  }
  return false;
}

// ---------- Notikumi ----------
$("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const result = await api("POST", "/api/admin/login", { password: $("password").value });
  if (result.ok) {
    $("password").value = "";
    $("login-msg").hidden = true;
    await showPanel();
  } else {
    showMessage($("login-msg"), result.data.error || "Neizdevās pieslēgties.", false);
  }
});

$("logout-btn").addEventListener("click", async () => {
  await api("POST", "/api/admin/logout");
  showLogin();
});

$("event-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = {
    title: $("f-title").value,
    description: $("f-description").value,
    location: $("f-location").value,
    event_date: $("f-date").value,
    capacity: Number($("f-capacity").value),
  };
  const result = editingId
    ? await api("PUT", `/api/admin/events/${editingId}`, payload)
    : await api("POST", "/api/admin/events", payload);

  if (handleUnauthorized(result)) return;

  showMessage($("form-msg"), result.ok ? result.data.message : result.data.error, result.ok);
  if (result.ok) {
    resetForm();
    await loadEvents();
  }
});

$("cancel-edit-btn").addEventListener("click", () => {
  resetForm();
  $("form-msg").hidden = true;
});

$("admin-events").addEventListener("click", async (event) => {
  const participantsBtn = event.target.closest(".participants-btn");
  if (participantsBtn) {
    const id = Number(participantsBtn.dataset.id);
    if (openParticipants.has(id)) {
      openParticipants.delete(id);
    } else {
      openParticipants.add(id);
    }
    await loadEvents();
    return;
  }

  const regDeleteBtn = event.target.closest(".reg-delete-btn");
  if (regDeleteBtn) {
    const name = regDeleteBtn.dataset.label;
    if (!confirm(`Vai dzēst dalībnieka “${name}” pieteikumu?`)) return;
    const result = await api("DELETE", `/api/admin/registrations/${regDeleteBtn.dataset.regid}`);
    if (handleUnauthorized(result)) return;
    await loadEvents();
    return;
  }

  const editBtn = event.target.closest(".edit-btn");
  if (editBtn) {
    startEdit(Number(editBtn.dataset.id));
    return;
  }

  const deleteBtn = event.target.closest(".delete-btn");
  if (deleteBtn) {
    const id = Number(deleteBtn.dataset.id);
    const e = events.find(ev => ev.id === id);
    if (!e) return;
    const warning = e.taken > 0
      ? `Vai dzēst pasākumu “${e.title}”? Tiks izdzēsti arī ${e.taken} pieteikumi.`
      : `Vai dzēst pasākumu “${e.title}”?`;
    if (!confirm(warning)) return;

    const result = await api("DELETE", `/api/admin/events/${id}`);
    if (handleUnauthorized(result)) return;
    if (id === editingId) resetForm();
    await loadEvents();
  }
});

// ---------- Sākums: vai jau esam ielogojušies? ----------
(async function init() {
  const result = await api("GET", "/api/admin/status");
  if (result.data.logged_in) {
    await showPanel();
  } else {
    showLogin();
  }
})();
