// Pasargā no XSS: teksts tiek ievietots kā teksts, nevis kā HTML.
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

let events = [];       // pasākumu saraksts (lai varētu atrast pasākumu pēc id)
let editingId = null;  // kuru pasākumu pašlaik labo (null = veido jaunu)

const $ = (id) => document.getElementById(id);

// Vienkāršs palīgs pieprasījumiem uz serveri
async function api(method, url, body) {
  const options = { method, headers: {} };
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  const response = await fetch(url, options);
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

// ---------- Pasākumu saraksts ----------
async function loadEvents() {
  const response = await fetch("/api/events");
  events = await response.json();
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
        <button type="button" class="edit-btn secondary-btn" data-id="${e.id}">Labot</button>
        <button type="button" class="delete-btn cancel-btn" data-id="${e.id}">Dzēst</button>
      </div>
    </article>
  `).join("");
}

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
