// Pasargā no XSS: teksts tiek ievietots kā teksts, nevis kā HTML.
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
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

    container.innerHTML = events.map(e => `
      <article class="event">
        <h2>${escapeHtml(e.title)}</h2>
        <p>${escapeHtml(e.description)}</p>
        <p class="meta">📅 ${escapeHtml(e.event_date)}</p>
        <p class="meta">📍 ${escapeHtml(e.location)}</p>
        <p class="meta ${e.free > 0 ? "free" : "full"}">
          ${e.free > 0 ? "Brīvas vietas: " + e.free + " no " + e.capacity : "Vietu vairs nav"}
        </p>
      </article>
    `).join("");
  } catch (err) {
    container.textContent = "Neizdevās ielādēt pasākumus. Mēģini vēlreiz.";
  }
}

loadEvents();
