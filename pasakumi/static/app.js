// Pasargā no XSS: teksts tiek ievietots kā teksts, nevis kā HTML.
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// ---------- Pārlūkā atcerētie pieteikumi (pasākuma id -> e-pasts) ----------
const STORAGE_KEY = "pasakumi_pieteikumi";

function readSaved() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch (err) {
    return {};
  }
}

function saveEmail(eventId, email) {
  try {
    const saved = readSaved();
    saved[eventId] = email;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch (err) { /* ja pārlūks neļauj saglabāt, nekas briesmīgs */ }
}

function forgetEmail(eventId) {
  try {
    const saved = readSaved();
    delete saved[eventId];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch (err) { /* ignorējam */ }
}

// Ziņa, kas jāparāda zem konkrētā pasākuma (apstiprinājums vai kļūda)
let notice = null; // { eventId, text, ok }

// ---------- Attēlošana ----------
function renderEvent(e) {
  const savedEmail = readSaved()[e.id];

  const noticeHtml = notice && notice.eventId === e.id
    ? `<p class="notice ${notice.ok ? "ok" : "error"}">${escapeHtml(notice.text)}</p>`
    : "";

  let actionHtml = "";
  if (savedEmail) {
    // Cilvēks jau ir pieteicies (šajā pārlūkā)
    actionHtml = `
      <div class="registered">
        <p>✅ Tu esi pieteicies ar e-pastu <strong>${escapeHtml(savedEmail)}</strong></p>
        <div class="actions">
          <button type="button" class="continue-btn" data-id="${e.id}">Turpināt</button>
          <button type="button" class="cancel-btn" data-id="${e.id}">Atcelt pieteikumu</button>
        </div>
      </div>`;
  } else {
    if (e.free > 0) {
      actionHtml += `
        <form class="signup" data-id="${e.id}">
          <input type="text" name="name" placeholder="Vārds" maxlength="100" required>
          <input type="email" name="email" placeholder="E-pasts" maxlength="150" required>
          <button type="submit">Pieteikties</button>
        </form>
        <p class="privacy-note">Piesakoties, tu piekrīti, ka tavs vārds un e-pasts tiek izmantoti pasākuma organizēšanai.
          <a href="/privatums">Privātuma informācija</a></p>`;
    }
    // Iespēja atcelt pieteikumu, ja pieteicies citā ierīcē/pārlūkā
    actionHtml += `
      <details class="cancel-details">
        <summary>Atcelt pieteikumu ar e-pastu</summary>
        <form class="cancel-form" data-id="${e.id}">
          <input type="email" name="email" placeholder="E-pasts, ar kuru pieteicies" maxlength="150" required>
          <button type="submit">Atcelt</button>
        </form>
      </details>`;
  }

  return `
    <article class="event">
      <h2>${escapeHtml(e.title)}</h2>
      <p>${escapeHtml(e.description)}</p>
      <p class="meta">📅 ${escapeHtml(e.event_date)}</p>
      <p class="meta">📍 ${escapeHtml(e.location)}</p>
      <p class="meta ${e.free > 0 ? "free" : "full"}">
        ${e.free > 0 ? "Brīvas vietas: " + e.free + " no " + e.capacity : "Vietu vairs nav"}
      </p>
      ${actionHtml}
      ${noticeHtml}
    </article>`;
}

async function loadEvents() {
  const container = document.getElementById("events");
  try {
    const response = await fetch("/api/events");
    const events = await response.json();

    if (events.length === 0) {
      container.textContent = "Pašlaik nav neviena pasākuma.";
      return;
    }
    container.innerHTML = events.map(renderEvent).join("");
  } catch (err) {
    container.textContent = "Neizdevās ielādēt pasākumus. Mēģini vēlreiz.";
  }
}

// ---------- Pieteikšanās un atcelšana ----------
async function sendPost(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  return { ok: response.ok, status: response.status, data };
}

async function register(form) {
  const eventId = Number(form.dataset.id);
  const email = form.elements.email.value.trim().toLowerCase();
  const result = await sendPost(`/api/events/${eventId}/register`, {
    name: form.elements.name.value,
    email: email,
  });
  if (result.ok) {
    saveEmail(eventId, email);
    notice = { eventId, text: result.data.message, ok: true };
  } else {
    // Ja serveris saka, ka šis e-pasts jau ir pieteicies, atceramies to arī šeit
    if (result.status === 409 && (result.data.error || "").includes("jau ir pieteicies")) {
      saveEmail(eventId, email);
    }
    notice = { eventId, text: result.data.error, ok: false };
  }
}

async function cancelRegistration(eventId, email) {
  const result = await sendPost(`/api/events/${eventId}/cancel`, { email });
  // Ja pieteikuma serverī vairs nav (404), arī lokāli to aizmirstam
  if (result.ok || result.status === 404) {
    forgetEmail(eventId);
  }
  notice = {
    eventId,
    text: result.ok ? result.data.message : result.data.error,
    ok: result.ok,
  };
}

// Formu iesūtīšana (pieteikšanās un atcelšana ar e-pastu)
document.getElementById("events").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const button = form.querySelector("button");
  button.disabled = true;

  try {
    if (form.classList.contains("signup")) {
      await register(form);
    } else if (form.classList.contains("cancel-form")) {
      await cancelRegistration(Number(form.dataset.id), form.elements.email.value);
    }
  } catch (err) {
    notice = { eventId: Number(form.dataset.id), text: "Savienojuma kļūda. Mēģini vēlreiz.", ok: false };
  }
  await loadEvents();
});

// Poga "Atcelt pieteikumu" (kad e-pasts jau ir atcerēts)
document.getElementById("events").addEventListener("click", async (event) => {
  // Poga "Turpināt": notīra šī pasākuma skatu, lai varētu pieteikt nākamo cilvēku.
  // Pieteikums serverī PALIEK, mainās tikai tas, ko rāda šis pārlūks.
  const continueBtn = event.target.closest(".continue-btn");
  if (continueBtn) {
    forgetEmail(Number(continueBtn.dataset.id));
    notice = null;
    await loadEvents();
    return;
  }

  const button = event.target.closest(".cancel-btn");
  if (!button) return;

  if (!confirm("Vai tiešām atcelt pieteikumu?")) return;

  const eventId = Number(button.dataset.id);
  button.disabled = true;
  try {
    await cancelRegistration(eventId, readSaved()[eventId]);
  } catch (err) {
    notice = { eventId, text: "Savienojuma kļūda. Mēģini vēlreiz.", ok: false };
  }
  await loadEvents();
});

loadEvents();
