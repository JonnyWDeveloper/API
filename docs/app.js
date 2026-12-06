"use strict";

const storageKey = "tournament-manager-v1";
const list = document.querySelector("#tournament-list");
const message = document.querySelector("#message");
const tournamentDialog = document.querySelector("#tournament-dialog");
const gameDialog = document.querySelector("#game-dialog");
const tournamentForm = document.querySelector("#tournament-form");
const gameForm = document.querySelector("#game-form");
let tournaments = [];
let editingTournamentId = null;
let gameTournamentId = null;
let editingGameId = null;
let storageAvailable = true;

function showError(text) {
  message.textContent = text;
}

function load() {
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored !== null) {
      const data = JSON.parse(stored);
      if (!Array.isArray(data) || !data.every(validTournament)) {
        throw new Error("Invalid saved data");
      }
      tournaments = data;
    }
  } catch (error) {
    storageAvailable = false;
    showError("Could not read saved data. Changes are disabled to avoid overwriting it.");
  }
}

function validTournament(item) {
  return item && typeof item.id === "string" && typeof item.title === "string" &&
    typeof item.start === "string" && typeof item.end === "string" &&
    Array.isArray(item.games) && item.games.every(game => game &&
      typeof game.id === "string" && typeof game.title === "string" && typeof game.date === "string");
}

function save(next) {
  if (!storageAvailable) return false;
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch (error) {
    showError("Could not save your changes. Check your browser storage settings and try again.");
    return false;
  }
  tournaments = next;
  showError("");
  render();
  return true;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function action(label, callback, danger = false) {
  const button = element("button", `text-button${danger ? " danger" : ""}`, label);
  button.type = "button";
  button.disabled = !storageAvailable;
  button.addEventListener("click", callback);
  return button;
}

function formatDate(value, withTime = false) {
  const date = new Date(withTime ? value : `${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, withTime
    ? { dateStyle: "medium", timeStyle: "short" }
    : { dateStyle: "medium" }).format(date);
}

function render() {
  document.querySelector("#new-tournament").disabled = !storageAvailable;
  document.querySelector("#tournament-count").textContent = `${tournaments.length} ${tournaments.length === 1 ? "tournament" : "tournaments"}`;
  list.replaceChildren();
  if (!tournaments.length) {
    const empty = element("div", "empty");
    empty.append(element("h3", "", "No tournaments yet"), element("p", "", "Create your first tournament to get started."));
    list.append(empty);
    return;
  }
  for (const tournament of tournaments) {
    const card = element("article", "tournament");
    const heading = element("div", "card-heading");
    const info = element("div");
    info.append(element("h3", "", tournament.title), element("div", "muted", `${formatDate(tournament.start)} – ${formatDate(tournament.end)}`));
    const actions = element("div", "actions");
    actions.append(
      action("Edit", () => openTournament(tournament)),
      action("Delete", () => {
        if (confirm(`Delete "${tournament.title}" and all its games?`)) {
          save(tournaments.filter(item => item.id !== tournament.id));
        }
      }, true)
    );
    heading.append(info, actions);
    const gamesHeading = element("div", "games-heading");
    gamesHeading.append(element("span", "", `Games (${tournament.games.length})`), action("+ Add game", () => openGame(tournament)));
    card.append(heading, gamesHeading);
    if (!tournament.games.length) card.append(element("p", "no-games", "No games added yet."));
    for (const game of tournament.games) {
      const row = element("div", "game-row");
      const details = element("div");
      details.append(element("div", "game-name", game.title), element("div", "muted", formatDate(game.date, true)));
      const gameActions = element("div", "actions");
      gameActions.append(
        action("Edit", () => openGame(tournament, game)),
        action("Delete", () => {
          if (confirm(`Delete "${game.title}"?`)) {
            save(tournaments.map(item => item.id === tournament.id
              ? { ...item, games: item.games.filter(entry => entry.id !== game.id) } : item));
          }
        }, true)
      );
      row.append(details, gameActions);
      card.append(row);
    }
    list.append(card);
  }
}

function openTournament(tournament = null) {
  editingTournamentId = tournament?.id ?? null;
  tournamentForm.reset();
  document.querySelector("#tournament-error").textContent = "";
  document.querySelector("#tournament-dialog-title").textContent = tournament ? "Edit tournament" : "New tournament";
  tournamentForm.elements.title.value = tournament?.title ?? "";
  tournamentForm.elements.start.value = tournament?.start ?? "";
  tournamentForm.elements.end.value = tournament?.end ?? "";
  tournamentDialog.showModal();
  tournamentForm.elements.title.focus();
}

function openGame(tournament, game = null) {
  gameTournamentId = tournament.id;
  editingGameId = game?.id ?? null;
  gameForm.reset();
  document.querySelector("#game-error").textContent = "";
  document.querySelector("#game-dialog-title").textContent = game ? "Edit game" : "New game";
  gameForm.elements.title.value = game?.title ?? "";
  gameForm.elements.date.value = game?.date ?? "";
  gameDialog.showModal();
  gameForm.elements.title.focus();
}

document.querySelector("#new-tournament").addEventListener("click", () => openTournament());
document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => document.getElementById(button.dataset.close).close());
});

tournamentForm.addEventListener("submit", event => {
  event.preventDefault();
  const title = tournamentForm.elements.title.value.trim();
  const start = tournamentForm.elements.start.value;
  const end = tournamentForm.elements.end.value;
  const error = document.querySelector("#tournament-error");
  if (!title) {
    error.textContent = "Enter a tournament name.";
    return;
  }
  if (end < start) {
    error.textContent = "End date must be on or after the start date.";
    return;
  }
  const existing = tournaments.find(item => item.id === editingTournamentId);
  const updated = { id: existing?.id ?? crypto.randomUUID(), title, start, end, games: existing?.games ?? [] };
  const next = existing ? tournaments.map(item => item.id === existing.id ? updated : item) : [...tournaments, updated];
  if (save(next)) tournamentDialog.close();
});

gameForm.addEventListener("submit", event => {
  event.preventDefault();
  const title = gameForm.elements.title.value.trim();
  const date = gameForm.elements.date.value;
  if (!title) {
    document.querySelector("#game-error").textContent = "Enter a game name.";
    return;
  }
  const tournament = tournaments.find(item => item.id === gameTournamentId);
  if (!tournament) {
    document.querySelector("#game-error").textContent = "This tournament no longer exists.";
    return;
  }
  const game = { id: editingGameId ?? crypto.randomUUID(), title, date };
  const games = editingGameId ? tournament.games.map(item => item.id === editingGameId ? game : item) : [...tournament.games, game];
  if (save(tournaments.map(item => item.id === tournament.id ? { ...item, games } : item))) gameDialog.close();
});

load();
render();
