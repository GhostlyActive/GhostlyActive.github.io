/**
 * Topic filter for the card grids.
 *
 * The chips are built here rather than written into the markup, so the counts
 * cannot drift from the cards and a visitor without JavaScript simply gets the
 * full grid instead of controls that do nothing.
 *
 * The chosen chip goes into the query string (`?studio=AR`), so a filtered view
 * is a link that can be sent. The fragment is left alone: it carries the reel
 * key and the section anchors.
 */
const FADE_MS = 220;

// One pending fade-out per bar, so a rebuild can cancel it — otherwise a reset
// inside those 220 ms is undone by the timer it did not know about.
const pendingHides = new Map();

function readTopics(element) {
  return (element.dataset.topics || "")
    .split("|")
    .map((topic) => topic.trim())
    .filter(Boolean);
}

/**
 * Chips that read differently from the topic they stand for. The topic itself
 * stays as it is: the encrypted cards and links already sent out use it too.
 */
function readLabels(bar) {
  return new Map(
    (bar.dataset.topicLabels || "")
      .split("|")
      .filter(Boolean)
      .map((pair) => pair.split("=").map((part) => part.trim())),
  );
}

function buildBar(bar) {
  const grid = document.querySelector(bar.dataset.filter);
  if (!grid) return;

  const cards = [...grid.children].filter((card) => card.dataset.topics);
  if (cards.length === 0) return;

  const label = bar.dataset.filterLabel || "projects";
  const topicLabels = readLabels(bar);
  const paramKey = (bar.dataset.filter || "").replace(/^#/, "").replace(/-grid$/, "");
  const topics = readTopics(bar).filter((topic) =>
    cards.some((card) => readTopics(card).includes(topic)),
  );

  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", `Filter ${label} by topic`);

  const status = document.createElement("p");
  status.className = "visually-hidden";
  status.setAttribute("role", "status");

  const chips = [null, ...topics].map((topic) => {
    const matching = topic === null ? cards : cards.filter((card) => readTopics(card).includes(topic));

    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "filter__chip";
    chip.setAttribute("aria-pressed", String(topic === null));
    chip.append(topic === null ? "All" : (topicLabels.get(topic) ?? topic));

    const count = document.createElement("span");
    count.className = "filter__count";
    count.textContent = String(matching.length);
    chip.append(count);

    chip.addEventListener("click", () => apply(topic));
    bar.append(chip);

    return { chip, topic, matching };
  });

  function apply(selected, { remember = true } = {}) {
    if (remember) {
      const params = new URLSearchParams(location.search);
      if (selected === null) params.delete(paramKey);
      else params.set(paramKey, selected);
      const query = params.toString();
      history.replaceState(null, "", `${location.pathname}${query ? `?${query}` : ""}${location.hash}`);
    }

    for (const { chip, topic, matching } of chips) {
      const active = topic === selected;
      chip.setAttribute("aria-pressed", String(active));
      if (active) status.textContent = `${matching.length} of ${cards.length} ${label} shown.`;
    }

    // Big and small cards are laid out for the full set. A selection leaves holes
    // in that pattern, so a filtered grid shows all of its cards at one size.
    if (selected === null) delete grid.dataset.filtered;

    const leaving = [];
    for (const card of cards) {
      if (selected === null || readTopics(card).includes(selected)) {
        card.hidden = false;
        card.classList.remove("is-leaving");
      } else if (!card.hidden) {
        card.classList.add("is-leaving");
        leaving.push(card);
      }
    }

    // The outgoing cards fade before the grid reflows, so the ones that stay
    // move once instead of jumping while their neighbours are still visible.
    clearTimeout(pendingHides.get(bar));
    pendingHides.set(
      bar,
      setTimeout(() => {
        for (const card of leaving) card.hidden = true;
        if (selected !== null) grid.dataset.filtered = "";
      }, FADE_MS),
    );
  }

  bar.append(status);
  bar.dataset.ready = "";

  // A chip named in the URL is pressed on arrival. The URL already says so,
  // which is why this one is not written back.
  const wanted = new URLSearchParams(location.search).get(paramKey);
  const preset = chips.find(({ topic }) => topic !== null && topic === wanted);
  if (preset) apply(preset.topic, { remember: false });
}

function buildAll() {
  for (const timer of pendingHides.values()) clearTimeout(timer);
  pendingHides.clear();

  for (const card of document.querySelectorAll(".work-card, .reel-card")) {
    card.hidden = false;
    card.classList.remove("is-leaving");
  }

  for (const grid of document.querySelectorAll("[data-filtered]")) delete grid.dataset.filtered;

  for (const bar of document.querySelectorAll(".filter[data-filter]")) {
    bar.replaceChildren();
    delete bar.dataset.ready;
    buildBar(bar);
  }
}

buildAll();

// extra.js appends cards long after this script has run, so the chips and their
// counts are rebuilt from whatever the grid holds at that moment.
document.addEventListener("cards:changed", buildAll);

// The brand in the navigation puts the page back to its loaded state. The
// query is dropped first, or the rebuild would press the chips straight back.
document.addEventListener("filters:reset", () => {
  history.replaceState(null, "", location.pathname + location.hash);
  buildAll();
});
