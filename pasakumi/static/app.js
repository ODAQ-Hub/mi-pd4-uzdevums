// Pasargā no XSS: teksts tiek ievietots kā teksts, nevis kā HTML.
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// Ziņa, kas jāparāda zem konkrētā pasākuma (apstiprinājums vai kļūda)
let notice = null; // { eventId, text, ok }

function renderEvent(e) {
  const hasNotice = notice && notice.eventId === e.id;
  const noticeHtml = hasNotice
    ? `<p class="notice ${notice.ok ? "ok" : "error"}">${escapeHtml(notice.text)}</p>`
    : "";

  const formHtml = e.free > 0
    ? `<form class="signup" data-id="${e.id}">
         <input type="text" name="name" placeholder="Vārds" maxlength="100" required>
         <input type="email" name="email" placeholder="E-pasts" maxlength="150" required>
         <button type="submit">Pieteikties</button>
       </form>`
    : "";

  return `
    <article class="event">
      <h2>${escapeHtml(e.title)}</h2>
      <p>${escapeHtml(e.description)}</p>
      <p class="meta">📅 ${escapeHtml(e.event_date)}</p>
      <p class="meta">📍 ${escapeHtml(e.location)}</p>
      <p class="meta ${e.free > 0 ? "free" : "full"}">
        ${e.free > 0 ? "Brīvas vietas: " + e.free + " no " + e.capacity : "Vietu vairs nav"}
      </p>
      ${formHtml}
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

// Pieteikšanās formas iesūtīšana (viens klausītājs visiem pasākumiem)
document.getElementById("events").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const eventId = Number(form.dataset.id);
  const button = form.querySelector("button");
  button.disabled = true;

  try {
    const response = await fetch(`/api/events/${eventId}/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.elements.name.value,
        email: form.elements.email.value,
      }),
    });
    const data = await response.json();
    notice = response.ok
      ? { eventId, text: data.message, ok: true }
      : { eventId, text: data.error, ok: false };
  } catch (err) {
    notice = { eventId, text: "Savienojuma kļūda. Mēģini vēlreiz.", ok: false };
  }

  await loadEvents(); // atjauno sarakstu, lai redzētu jauno brīvo vietu skaitu
});

loadEvents();
