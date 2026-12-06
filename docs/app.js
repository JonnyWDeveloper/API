"use strict";

const KEY = "tournament-manager-v2";
const OLD_KEY = "tournament-manager-v1";
const message = document.querySelector("#message");
const tournamentList = document.querySelector("#tournament-list");
const workspace = document.querySelector("#workspace");
const tournamentForm = document.querySelector("#tournament-form");
const tournamentName = document.querySelector("#tournament-name");
let tournaments = [];
let selectedId = null;
let storageAvailable = true;

function node(tag, className = "", text) {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text !== undefined) result.textContent = text;
  return result;
}

function button(text, className, handler) {
  const result = node("button", className, text);
  result.type = "button";
  result.disabled = !storageAvailable;
  result.addEventListener("click", handler);
  return result;
}

function readData() {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored !== null) {
      const data = JSON.parse(stored);
      if (!Array.isArray(data) || !data.every(validTournament)) throw new Error("Invalid tournament data");
      tournaments = data;
    } else {
      const old = localStorage.getItem(OLD_KEY);
      if (old !== null) {
        const data = JSON.parse(old);
        if (!Array.isArray(data) || !data.every(item => item && typeof item.id === "string" &&
          typeof item.title === "string" && Array.isArray(item.games) &&
          item.games.every(game => game && typeof game.title === "string" && typeof game.date === "string"))) {
          throw new Error("Invalid previous data");
        }
        tournaments = data.map(item => ({
          id: item.id, name: item.title, teams: [], fixtures: [],
          legacyGames: item.games.map(game => ({ title: game.title, date: game.date }))
        }));
        localStorage.setItem(KEY, JSON.stringify(tournaments));
      } else {
        tournaments = [];
      }
    }
  } catch (error) {
    storageAvailable = false;
    message.textContent = "Could not read or migrate saved data. Editing is disabled so your data is not overwritten.";
  }
}

function validTournament(item) {
  return item && typeof item.id === "string" && typeof item.name === "string" &&
    Array.isArray(item.teams) && item.teams.every(team => team && typeof team.id === "string" && typeof team.name === "string") &&
    Array.isArray(item.fixtures) && item.fixtures.every(fixture => fixture &&
      Number.isInteger(fixture.round) && typeof fixture.home === "string" && typeof fixture.away === "string" &&
      item.teams.some(team => team.id === fixture.home) && item.teams.some(team => team.id === fixture.away) &&
      ((fixture.homeScore === null && fixture.awayScore === null) ||
       (Number.isSafeInteger(fixture.homeScore) && fixture.homeScore >= 0 &&
        Number.isSafeInteger(fixture.awayScore) && fixture.awayScore >= 0))) &&
    Array.isArray(item.legacyGames) && item.legacyGames.every(game => game && typeof game.title === "string" && typeof game.date === "string");
}

function save(next) {
  if (!storageAvailable) return false;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch (error) {
    message.textContent = "Could not save your changes. Check your browser storage settings and try again.";
    return false;
  }
  tournaments = next;
  message.textContent = "";
  render();
  return true;
}

function updateTournament(id, transform) {
  return save(tournaments.map(item => item.id === id ? transform(item) : item));
}

function roundRobin(teams) {
  const rotation = teams.map(team => team.id);
  if (rotation.length % 2) rotation.push(null);
  const fixtures = [];
  for (let round = 1; round < rotation.length; round++) {
    for (let i = 0; i < rotation.length / 2; i++) {
      const home = rotation[i];
      const away = rotation[rotation.length - 1 - i];
      if (home !== null && away !== null) fixtures.push({ round, home, away, homeScore: null, awayScore: null });
    }
    rotation.splice(1, 0, rotation.pop());
  }
  return fixtures;
}

function updateTeams(tournament, teams) {
  const fixtures = tournament.fixtures.length && teams.length >= 2
    ? roundRobin(teams).map(fixture => {
      const previous = tournament.fixtures.find(item =>
        (item.home === fixture.home && item.away === fixture.away) ||
        (item.home === fixture.away && item.away === fixture.home));
      return previous ? { ...previous, round: fixture.round } : fixture;
    })
    : [];
  return { ...tournament, teams, fixtures };
}

function standings(tournament) {
  const rows = tournament.teams.map(team => ({ ...team, played: 0, won: 0, drawn: 0, lost: 0, for: 0, against: 0, points: 0 }));
  const byId = new Map(rows.map(row => [row.id, row]));
  for (const fixture of tournament.fixtures) {
    if (fixture.homeScore === null) continue;
    const home = byId.get(fixture.home);
    const away = byId.get(fixture.away);
    home.played++; away.played++;
    home.for += fixture.homeScore; home.against += fixture.awayScore;
    away.for += fixture.awayScore; away.against += fixture.homeScore;
    if (fixture.homeScore > fixture.awayScore) { home.won++; away.lost++; home.points += 3; }
    else if (fixture.homeScore < fixture.awayScore) { away.won++; home.lost++; away.points += 3; }
    else { home.drawn++; away.drawn++; home.points++; away.points++; }
  }
  return rows.sort((a, b) => b.points - a.points || (b.for - b.against) - (a.for - a.against) || b.for - a.for || a.name.localeCompare(b.name));
}

function render() {
  tournamentForm.querySelector("button").disabled = !storageAvailable;
  tournamentList.replaceChildren();
  if (!tournaments.length) tournamentList.append(node("p", "muted", "No tournaments yet."));
  for (const tournament of tournaments) {
    const select = button(tournament.name, `tournament-select${selectedId === tournament.id ? " active" : ""}`, () => {
      selectedId = tournament.id;
      render();
    });
    if (selectedId === tournament.id) select.setAttribute("aria-current", "true");
    tournamentList.append(select);
  }
  workspace.replaceChildren();
  const tournament = tournaments.find(item => item.id === selectedId);
  if (!tournament) {
    const empty = node("div", "panel empty");
    empty.append(node("h2", "", "Ready to play?"), node("p", "muted", "Create or select a tournament to get started."));
    workspace.append(empty);
    return;
  }
  renderOverview(tournament);
  renderTeams(tournament);
  renderStandings(tournament);
  renderFixtures(tournament);
}

function renderOverview(tournament) {
  const panel = node("div", "panel workspace-panel");
  const heading = node("div", "heading-row");
  const title = node("div");
  title.append(node("p", "eyebrow", "TOURNAMENT"), node("h2", "", tournament.name),
    node("p", "muted", `${tournament.teams.length} teams · ${tournament.fixtures.length} fixtures`));
  const actions = node("div", "actions");
  actions.append(button("Rename", "secondary small", () => {
    const name = prompt("Tournament name", tournament.name);
    if (name === null) return;
    if (!name.trim() || name.trim().length > 60) { message.textContent = "Tournament name must be 1–60 characters."; return; }
    updateTournament(tournament.id, item => ({ ...item, name: name.trim() }));
  }), button("Delete", "danger small", () => {
    if (!confirm(`Delete "${tournament.name}" and all its teams and results?`)) return;
    if (save(tournaments.filter(item => item.id !== tournament.id))) { selectedId = null; render(); }
  }));
  heading.append(title, actions);
  panel.append(heading);
  if (tournament.legacyGames.length) {
    const legacy = node("div", "legacy");
    legacy.append(node("h3", "", "Games from the previous app"), node("p", "helper", "These earlier entries are kept for reference and are not part of the fixture schedule."));
    const list = node("ul");
    for (const game of tournament.legacyGames) list.append(node("li", "", `${game.title} — ${game.date}`));
    legacy.append(list);
    panel.append(legacy);
  }
  workspace.append(panel);
}

function renderTeams(tournament) {
  const panel = node("div", "panel workspace-panel");
  const locked = tournament.fixtures.length > 0;
  const heading = node("div", "heading-row");
  heading.append(node("h3", "", "Teams"));
  if (!locked) {
    const generate = button("Generate fixtures", "primary small", () => {
      if (updateTournament(tournament.id, item => ({ ...item, fixtures: roundRobin(item.teams) }))) {
        document.querySelector("#fixtures").scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
    generate.disabled = tournament.teams.length < 2 || !storageAvailable;
    heading.append(generate);
  }
  panel.append(heading);
  const form = node("form", "team-form");
  const input = node("input");
  input.placeholder = "Team name";
  input.setAttribute("aria-label", "Team name");
  input.maxLength = 60;
  input.required = true;
  input.disabled = !storageAvailable;
  const submit = node("button", "primary", "Add team");
  submit.disabled = !storageAvailable;
  form.append(input, submit);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const name = input.value.trim();
    if (!name) { message.textContent = "Enter a team name."; return; }
    if (tournament.teams.length >= 32) { message.textContent = "A tournament can have at most 32 teams."; return; }
    if (tournament.teams.some(team => team.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      message.textContent = "Team names must be unique within a tournament."; return;
    }
    updateTournament(tournament.id, item => updateTeams(item, [...item.teams, { id: crypto.randomUUID(), name }]));
  });
  panel.append(form);
  panel.append(node("p", "helper", locked
    ? "Adding or removing teams rebuilds the schedule. Existing results between remaining teams are kept; rounds may change."
    : tournament.teams.length < 2
      ? "Add at least two teams to enable Generate fixtures."
      : "Ready to schedule? Select Generate fixtures above."));
  const list = node("div", "team-list");
  if (!tournament.teams.length) list.append(node("p", "helper", "Add at least two teams to generate fixtures."));
  for (const team of tournament.teams) {
    const row = node("div", "team-row");
    const remove = button("Remove", "danger small", () => {
      if (tournament.fixtures.some(fixture => (fixture.home === team.id || fixture.away === team.id) && fixture.homeScore !== null) &&
          !confirm(`Remove "${team.name}"? Its fixtures and recorded scores will be deleted.`)) return;
      updateTournament(tournament.id, item => updateTeams(item, item.teams.filter(entry => entry.id !== team.id)));
    });
    remove.setAttribute("aria-label", `Remove ${team.name}`);
    row.append(node("span", "", team.name), remove);
    list.append(row);
  }
  panel.append(list);
  workspace.append(panel);
}

function renderStandings(tournament) {
  const panel = node("div", "panel workspace-panel");
  panel.append(node("h3", "", "Standings"), node("p", "helper", "Win: 3 points · Draw: 1 point · Loss: 0 points. Ties are sorted by goal difference, goals scored, then name."));
  if (!tournament.teams.length) {
    panel.append(node("p", "helper", "Add teams to see the table."));
    workspace.append(panel);
    return;
  }
  const wrap = node("div", "table-wrap");
  const table = node("table");
  const head = node("thead");
  const header = node("tr");
  for (const text of ["Team", "P", "W", "D", "L", "GF", "GA", "GD", "Pts"]) header.append(node("th", "", text));
  head.append(header);
  const body = node("tbody");
  for (const row of standings(tournament)) {
    const tr = node("tr");
    for (const value of [row.name, row.played, row.won, row.drawn, row.lost, row.for, row.against, row.for - row.against, row.points]) {
      tr.append(node("td", "", String(value)));
    }
    body.append(tr);
  }
  table.append(head, body);
  wrap.append(table);
  panel.append(wrap);
  workspace.append(panel);
}

function renderFixtures(tournament) {
  const panel = node("div", "panel workspace-panel");
  panel.id = "fixtures";
  const heading = node("div", "heading-row");
  const title = node("div");
  title.append(node("h3", "", "Fixtures & results"), node("p", "helper", "Each team plays every other team once."));
  const controls = node("div", "actions");
  if (tournament.fixtures.length) {
    controls.append(button("Reset schedule", "danger small", () => {
      if (confirm("Reset all fixtures and scores? This cannot be undone.")) {
        updateTournament(tournament.id, item => ({ ...item, fixtures: [] }));
      }
    }));
  }
  heading.append(title, controls);
  panel.append(heading);
  if (!tournament.fixtures.length) panel.append(node("p", "helper", "Add teams, then select Generate fixtures in the Teams section."));
  let round = 0;
  tournament.fixtures.forEach((fixture, index) => {
    if (fixture.round !== round) {
      round = fixture.round;
      panel.append(node("h4", "round-title", `Round ${round}`));
    }
    const home = tournament.teams.find(team => team.id === fixture.home);
    const away = tournament.teams.find(team => team.id === fixture.away);
    const row = node("div", "fixture-row");
    const name = node("div", "fixture-name");
    name.append(node("strong", "", home.name), document.createTextNode(" vs "), node("strong", "", away.name));
    const form = node("form", "score-form");
    const homeScore = scoreInput(home.name, fixture.homeScore);
    const awayScore = scoreInput(away.name, fixture.awayScore);
    const submit = node("button", "secondary small", "Save");
    submit.disabled = !storageAvailable;
    form.append(homeScore, node("span", "", "–"), awayScore, submit);
    if (fixture.homeScore !== null) {
      form.append(button("Clear", "danger small", () => setScore(tournament.id, index, null, null)));
    }
    form.addEventListener("submit", event => {
      event.preventDefault();
      const homeValue = Number(homeScore.value);
      const awayValue = Number(awayScore.value);
      if (homeScore.value === "" || awayScore.value === "" || !Number.isSafeInteger(homeValue) || !Number.isSafeInteger(awayValue) ||
          homeValue < 0 || awayValue < 0 || homeValue > 999 || awayValue > 999) {
        message.textContent = "Enter both scores as whole numbers from 0 to 999.";
        return;
      }
      setScore(tournament.id, index, homeValue, awayValue);
    });
    row.append(name, form);
    panel.append(row);
  });
  workspace.append(panel);
}

function scoreInput(team, score) {
  const input = node("input");
  input.type = "number";
  input.min = "0";
  input.max = "999";
  input.step = "1";
  input.required = true;
  input.value = score === null ? "" : String(score);
  input.setAttribute("aria-label", `${team} score`);
  input.disabled = !storageAvailable;
  return input;
}

function setScore(id, index, homeScore, awayScore) {
  updateTournament(id, item => ({
    ...item, fixtures: item.fixtures.map((fixture, i) => i === index ? { ...fixture, homeScore, awayScore } : fixture)
  }));
}

tournamentForm.addEventListener("submit", event => {
  event.preventDefault();
  const name = tournamentName.value.trim();
  if (!name) { message.textContent = "Enter a tournament name."; return; }
  const tournament = { id: crypto.randomUUID(), name, teams: [], fixtures: [], legacyGames: [] };
  const previousSelection = selectedId;
  selectedId = tournament.id;
  if (save([...tournaments, tournament])) tournamentForm.reset();
  else selectedId = previousSelection;
});

window.addEventListener("storage", event => {
  if (event.key !== KEY && event.key !== null) return;
  readData();
  if (!tournaments.some(item => item.id === selectedId)) selectedId = tournaments[0]?.id ?? null;
  render();
});

readData();
selectedId = tournaments[0]?.id ?? null;
render();
