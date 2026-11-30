/* Top Pronos — client PWA */
const FLAGS = {
  TR: "🇹🇷", SE: "🇸🇪", DK: "🇩🇰", ES: "🇪🇸", FR: "🇫🇷", IT: "🇮🇹",
  EN: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", GB: "🇬🇧", AR: "🇦🇷", BR: "🇧🇷", MX: "🇲🇽", PL: "🇵🇱",
  RO: "🇷🇴", GR: "🇬🇷", HR: "🇭🇷", BG: "🇧🇬", UA: "🇺🇦", NL: "🇳🇱",
  UY: "🇺🇾", BO: "🇧🇴", CL: "🇨🇱", US: "🇺🇸", CA: "🇨🇦", EG: "🇪🇬",
  DZ: "🇩🇿", SI: "🇸🇮", CY: "🇨🇾", MK: "🇲🇰", DE: "🇩🇪", AZ: "🇦🇿",
  AE: "🇦🇪", QA: "🇶🇦", IR: "🇮🇷", SA: "🇸🇦", IQ: "🇮🇶", HN: "🇭🇳",
  GT: "🇬🇹", PT: "🇵🇹", BE: "🇧🇪", CH: "🇨🇭", AT: "🇦🇹", NO: "🇳🇴",
  FI: "🇫🇮", CZ: "🇨🇿", SK: "🇸🇰", HU: "🇭🇺", RS: "🇷🇸", JP: "🇯🇵",
  KR: "🇰🇷", CN: "🇨🇳", IN: "🇮🇳", AU: "🇦🇺", ZA: "🇿🇦", MA: "🇲🇦",
  TN: "🇹🇳", NG: "🇳🇬", SN: "🇸🇳", CI: "🇨🇮", CM: "🇨🇲", GH: "🇬🇭",
  KE: "🇰🇪", CR: "🇨🇷", PE: "🇵🇪", EC: "🇪🇨", PY: "🇵🇾", VE: "🇻🇪",
  CO: "🇨🇴", JM: "🇯🇲", BA: "🇧🇦", AL: "🇦🇱", GE: "🇬🇪", AD: "🇦🇩", KZ: "🇰🇿", LT: "🇱🇹",
};
const FAV_KEY = "toppronos-favs";
const SEEN_KEY = "toppronos-results-seen";
const state = {
  data: null,
  date: null,
  tab: "tip",
  query: "",
  filter: "all",
  favs: new Set(JSON.parse(localStorage.getItem(FAV_KEY) || "[]")),
  datesWithData: [],
  results: null,
  newResults: [],
  calYear: null,
  calMonth: null,
  calSelected: null,
  live: null,
  week: null,
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]));

function fmtOdds(n) {
  if (n == null || n === "") return "n.d.";
  const x = Number(n);
  if (Number.isNaN(x)) return "n.d.";
  return x.toFixed(2).replace(".", ",");
}

function confClass(c) {
  const t = (c || "").toLowerCase();
  if (t.includes("très") || t === "élevée" || t.startsWith("élev")) return "";
  if (t.includes("faible")) return "c-low";
  return "c-mid";
}

function statusLabel(m) {
  if (m.status === "FT") return "Terminé";
  if (m.status === "HT") return "Mi-temps";
  if (m.status === "LIVE") return m.minute != null ? `${m.minute}ʹ` : "En direct";
  if (m.status === "NS" || m.status === "SCHED") {
    return m.kickoffParis ? `${m.kickoffParis.replace("h", ":")} · Paris` : "À venir";
  }
  return m.status || "n.d.";
}

function isLive(m) {
  return m.status === "LIVE" || m.status === "HT";
}

function pickBadge(p) {
  if (!p) return "";
  const m = (p.market || "").toUpperCase();
  const label = p.label || "";
  if (m === "1" || m === "X" || m === "2" || m === "1X" || m === "12" || m === "X2") return m;
  if (/plus de\s*([0-9]+[.,][0-9]+)/i.test(label)) return "+" + RegExp.$1.replace(".", ",");
  if (/moins de\s*([0-9]+[.,][0-9]+)/i.test(label)) return "−" + RegExp.$1.replace(".", ",");
  if (m === "BTTS" || /deux équipes/i.test(label)) return "BTTS";
  if (m === "CRN" || /corner/i.test(label)) return "Corners";
  if (m === "OU") return label.replace("buts", "").trim();
  return (p.label || m || "?").slice(0, 18);
}

function settle(market, score, status, pickLabel) {
  if (!score || score.home == null || score.away == null) return "pending";
  const hg = Number(score.home), ag = Number(score.away);
  const tot = hg + ag;
  const ft = status === "FT";
  const raw = String(market || pickLabel || "").toUpperCase().replace(",", ".");
  const over = raw.match(/^(?:O|OVER)\s*([0-9]+(?:\.[0-9]+)?)/) || /PLUS DE\s*([0-9]+(?:[.,][0-9]+)?)/i.exec(String(pickLabel || market || ""));
  const under = raw.match(/^(?:U|UNDER)\s*([0-9]+(?:\.[0-9]+)?)/) || /MOINS DE\s*([0-9]+(?:[.,][0-9]+)?)/i.exec(String(pickLabel || market || ""));

  const win1 = /GAGNANT/.test(String(pickLabel || "").toUpperCase()) && raw === "1";

  if (over) {
    const line = parseFloat(String(over[1]).replace(",", "."));
    if (tot > line) return "won";
    if (ft) return "lost";
    return "pending";
  }
  if (under) {
    const line = parseFloat(String(under[1]).replace(",", "."));
    if (tot > line) return "lost";
    if (ft) return "won";
    return "pending";
  }
  if (raw === "BTTS" || /DEUX ÉQUIPES MARQUENT|LES DEUX ÉQUIPES MARQUENT/i.test(pickLabel || "")) {
    if (hg > 0 && ag > 0) return "won";
    if (ft) return "lost";
    return "pending";
  }
  if (raw === "1X" || /DOUBLE CHANCE 1X/i.test(pickLabel || "")) {
    if (ft) return hg >= ag ? "won" : "lost";
    return "pending";
  }
  if (raw === "X2" || /DOUBLE CHANCE X2/i.test(pickLabel || "")) {
    if (ft) return ag >= hg ? "won" : "lost";
    return "pending";
  }
  if (raw === "12" || /DOUBLE CHANCE 12/i.test(pickLabel || "")) {
    if (ft) return hg !== ag ? "won" : "lost";
    return "pending";
  }
  if (raw === "1" || win1 || /GAGNANT/.test(String(pickLabel || "").toUpperCase()) && !/DOUBLE/.test(String(pickLabel || "").toUpperCase())) {
    // "Hammarby gagnant" is market "1"
    if (raw === "1" || /^1$/.test(raw)) {
      if (ft) return hg > ag ? "won" : "lost";
      return "pending";
    }
  }
  if (raw === "2") {
    if (ft) return ag > hg ? "won" : "lost";
    return "pending";
  }
  if (raw === "X") {
    if (ft) return hg === ag ? "won" : "lost";
    return "pending";
  }
  return "pending";
}

function tagLabel(st) {
  if (st === "won") return "Gagnant ✅";
  if (st === "lost") return "Perdant ❌";
  if (st === "unverified") return "Non vérifié";
  return "En attente";
}

function dayResults() {
  return (state.results && state.results.days && state.date)
    ? state.results.days[state.date] : null;
}

function officialLegStatus(kind, ticketId, matchId) {
  const day = dayResults();
  if (!day) return null;
  if (kind === "topTip") {
    const leg = ((day.topTip && day.topTip.legs) || []).find((l) => l.matchId === matchId);
    return leg ? leg.status : null;
  }
  const ticket = (day.tickets || []).find((x) => x.id === ticketId);
  const leg = ticket && (ticket.legs || []).find((l) => l.matchId === matchId);
  return leg ? leg.status : null;
}

function officialBundleStatus(kind, ticketId) {
  const day = dayResults();
  if (!day) return null;
  if (kind === "topTip") return day.topTip ? day.topTip.status : null;
  const ticket = (day.tickets || []).find((x) => x.id === ticketId);
  return ticket ? ticket.status : null;
}

function isPastDate(iso) {
  if (!iso) return false;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
  return iso < today;
}

function applyResultsToData(data) {
  const day = state.results && state.results.days && data.date
    ? state.results.days[data.date] : null;
  if (!day) return { ...data, resultsDay: null };
  const past = isPastDate(data.date);
  const matches = (data.matches || []).map((m) => {
    const r = day.matches && day.matches[m.id];
    if (!r) {
      if (past && (m.status === "LIVE" || m.status === "HT")) {
        return { ...m, status: "NS", score: null, minute: null };
      }
      return m;
    }
    const copy = { ...m };
    if (r.score && r.score.home != null) {
      copy.score = r.score;
      copy.status = r.status || "FT";
      if (r.htScore) copy.htScore = r.htScore;
      if (r.source) copy.scoreSource = "Score : " + r.source;
    } else if (past && (copy.status === "LIVE" || copy.status === "HT")) {
      copy.status = r.status === "NS" ? "NS" : "NS";
      copy.score = null;
      copy.minute = null;
    } else if (r.status && r.status !== "unverified") {
      copy.status = r.status;
    }
    if (r.scorerNote) copy.scorerNote = r.scorerNote;
    return copy;
  });
  return { ...data, matches, resultsDay: day };
}

function settleStatus(market, score, status, pickLabel, official) {
  if (official) return official;
  return settle(market, score, status, pickLabel);
}

function saveFavs() {
  localStorage.setItem(FAV_KEY, JSON.stringify([...state.favs]));
}

function toggleFav(id, ev) {
  if (ev) ev.stopPropagation();
  if (state.favs.has(id)) state.favs.delete(id);
  else state.favs.add(id);
  saveFavs();
  render();
}

function matchById(id) {
  return (state.data.matches || []).find((m) => m.id === id);
}


function consensusClass(label) {
  const t = (label || "").toLowerCase();
  if (t.includes("fort") && !t.includes("non")) return "fort";
  if (t.includes("moyen +") || t.includes("moyenne +")) return "moyenplus";
  if (t.includes("divergent")) return "divergent";
  if (t.includes("moyen")) return "moyen";
  return "";
}

function fmtProbs(p) {
  if (!p) return "";
  const bits = [];
  if (p.home != null) bits.push("1 " + p.home + " %");
  if (p.draw != null) bits.push("N " + p.draw + " %");
  if (p.away != null) bits.push("2 " + p.away + " %");
  return bits.join(" · ");
}

function sourceRow(s) {
  if (s.status !== "ok") {
    return `<tr><td>${esc(s.name || s.id)}</td><td class="src-no" colspan="2">${esc(s.reason || "Non disponible")}</td></tr>`;
  }
  const pred = [s.pred1x2 ? ("1N2 : " + s.pred1x2) : "", s.correctScore ? ("score " + s.correctScore) : "", s.doubleChance ? ("DC " + s.doubleChance) : "", s.tip && s.tip !== s.pred1x2 ? ("tip " + s.tip) : ""].filter(Boolean).join(" · ");
  const extra = [];
  if (s.probs) extra.push(fmtProbs(s.probs));
  if (s.over25 && s.over25.pred) extra.push((s.over25.pred === "Over" ? "Plus" : "Moins") + " de 2,5" + (s.over25.over != null ? " (" + s.over25.over + " % / " + s.over25.under + " %)" : ""));
  if (s.btts && s.btts.pred) extra.push("BTTS " + (s.btts.pred === "Yes" ? "oui" : "non") + (s.btts.yes != null ? " (" + s.btts.yes + " %)" : ""));
  const link = s.url ? ` <a href="${esc(s.url)}" target="_blank" rel="noopener">source</a>` : "";
  return `<tr><td>${esc(s.name || s.id)}${link}</td><td class="src-ok">${esc(pred || "—")}</td><td>${esc(extra.join(" · ") || "")}</td></tr>`;
}

function consensusChip(c) {
  if (!c) return "";
  if (c.score == null && (c.label === "non disponible" || !c.label)) {
    return `<div class="consensus">Consensus : non disponible</div>`;
  }
  return `<div class="consensus ${consensusClass(c.label)}">Consensus ${c.score != null ? c.score + " · " : ""}${esc(c.label || "")}</div>`;
}

function sourcesBlock(m) {
  const srcs = m.externalSources || [];
  if (!srcs.length && !m.consensus) return "";
  const rows = srcs.map(sourceRow).join("");
  const sum = m.consensus && m.consensus.summary ? `<p class="muted" style="font-size:.75rem;margin:6px 0 0">${esc(m.consensus.summary)}</p>` : "";
  return `${consensusChip(m.consensus)}
    <dt>Modèles IA (sources publiques)</dt>
    <dd><table class="sources"><thead><tr><th>Source</th><th>Pronostic</th><th>Probabilités</th></tr></thead><tbody>${rows}</tbody></table>${sum}</dd>`;
}

function cardHTML(m) {

  const flag = FLAGS[m.countryCode] || "🏳️";
  const fav = state.favs.has(m.id);
  const live = isLive(m);
  const hasScore = m.score && m.score.home != null;
  const scoreCls = live ? "score live" : "score";
  const scoreTxt = hasScore ? `${m.score.home}–${m.score.away}` : (m.kickoffParis ? m.kickoffParis : "—");
  const ht = m.htScore && m.htScore.home != null ? `MT ${m.htScore.home}–${m.htScore.away}` : (m.status === "FT" || m.status === "HT" ? "MT n.d." : "");
  const p = m.prediction;
  const league = [m.country, m.league, m.round].filter(Boolean).join(" · ");
  let pickBlock = `<p class="no-pick">Pronostic : non disponible</p>`;
  if (p) {
    pickBlock = `
      <div class="pick-row">
        <span class="badge">${esc(pickBadge(p))}</span>
        <span class="odds">${esc(fmtOdds(p.odds))}</span>
        <span class="conf ${confClass(p.confidence)}">${esc(p.confidence || "")}</span>
        <span class="tag ${settle(p.market, m.score, m.status, p.label)}">${tagLabel(settle(p.market, m.score, m.status, p.label))}</span>
      </div>
      <p class="explain">${esc(p.explanation || "")}</p>`;
  }
  const details = [];
  if (m.venue) details.push(`<dt>Lieu</dt><dd>${esc(m.venue)}${m.referee ? " · Arbitre : " + esc(m.referee) : ""}</dd>`);
  if (m.scorerNote) details.push(`<dt>Buteurs</dt><dd>${esc(m.scorerNote)}</dd>`);
  if (p && m.otherPicks && m.otherPicks.length) {
    details.push(`<dt>Autres sélections</dt><dd>${m.otherPicks.map((x) => `${esc(x.label)} @ ${esc(fmtOdds(x.odds))} (${esc(x.confidence)}) — ${esc(x.explanation)}`).join("<br>")}</dd>`);
  }
  if (m.odds1x2) details.push(`<dt>Cotes 1N2</dt><dd>1 : ${esc(fmtOdds(m.odds1x2.home))} · N : ${esc(fmtOdds(m.odds1x2.draw))} · 2 : ${esc(fmtOdds(m.odds1x2.away))}</dd>`);
  if (m.form) details.push(`<dt>Forme</dt><dd>${esc(m.form)}</dd>`);
  if (m.absences) details.push(`<dt>Absents</dt><dd>${esc(m.absences)}</dd>`);
  if (m.h2h) details.push(`<dt>Confrontations</dt><dd>${esc(m.h2h)}</dd>`);
  if (m.stats) details.push(`<dt>Stats</dt><dd>${esc(m.stats)}</dd>`);
  if (m.sources || m.scoreSource) details.push(`<dt>Sources</dt><dd>${esc(m.sources || m.scoreSource)}</dd>`);
  if (m.externalSources || m.consensus) details.push(sourcesBlock(m));
  const detailsBtn = details.length
    ? `<button class="details-btn" data-open="${esc(m.id)}">Voir le détail</button><dl class="details" id="d-${esc(m.id)}">${details.join("")}</dl>`
    : "";

  return `<article class="card" data-id="${esc(m.id)}">
    <div class="card-head">
      <span class="flag">${flag}</span>
      <span class="league">${esc(league)}</span>
      <button class="star ${fav ? "on" : ""}" aria-label="Favori" data-fav="${esc(m.id)}">${fav ? "★" : "☆"}</button>
    </div>
    <div class="teams">
      <div class="team">${esc(m.home)}</div>
      <div class="score-box">
        <div class="${hasScore ? scoreCls : "score"}">${esc(String(scoreTxt))}</div>
        <div class="meta-score">${esc(ht)}</div>
        <div class="status ${live ? "live" : (m.status === "FT" ? "ft" : "")}">${esc(statusLabel(m))}</div>
      </div>
      <div class="team away">${esc(m.away)}</div>
    </div>
    ${pickBlock}
    ${m.consensus ? consensusChip(m.consensus) : ""}
    ${detailsBtn}
  </article>`;
}



const LEAGUE_BY_ID = {
  8:["Premier League","Angleterre"],9:["Championship","Angleterre"],24:["FA Cup","Angleterre"],
  72:["Eredivisie","Pays-Bas"],82:["Bundesliga","Allemagne"],85:["2. Bundesliga","Allemagne"],
  181:["Admiral Bundesliga","Autriche"],208:["Pro League","Belgique"],271:["Superliga","Danemark"],
  301:["Ligue 1","France"],304:["Ligue 2","France"],325:["Super League","Grèce"],
  384:["Serie A","Italie"],387:["Serie B","Italie"],444:["Eliteserien","Norvège"],
  462:["Liga Portugal","Portugal"],501:["Premiership","Écosse"],564:["Liga","Espagne"],
  567:["La Liga 2","Espagne"],591:["Super League","Suisse"],600:["Super Lig","Turquie"],
  636:["Liga Profesional","Argentine"],648:["Serie A","Brésil"],743:["Liga MX","Mexique"],
  779:["MLS","États-Unis"],968:["J1 League","Japon"],1116:["Copa Sudamericana",null],
  1122:["Copa Libertadores",null],1659:["Superliga Play-offs","Danemark"],1932:["Super League - Playoffs","Grèce"],
};
const LEAGUE_ALIAS = {
  "la liga":"Liga","liga (d1 espagnole)":"Liga","liga":"Liga",
  "primeira liga":"Liga Portugal","liga portugal":"Liga Portugal",
  "segunda división":"La Liga 2","segunda division":"La Liga 2","la liga 2":"La Liga 2",
  "serie a":"Serie A","serie b":"Serie B","premier league":"Premier League",
  "championship":"Championship","fa cup":"FA Cup","bundesliga":"Bundesliga",
  "2. bundesliga":"2. Bundesliga","ligue 1":"Ligue 1","ligue 2":"Ligue 2",
  "eredivisie":"Eredivisie","premiership":"Premiership","scottish premiership":"Premiership",
  "eliteserien":"Eliteserien","superliga":"Superliga","super lig":"Super Lig","süper lig":"Super Lig",
};
const COUNTRY_FR = {
  "angleterre":"Angleterre","england":"Angleterre","france":"France","espagne":"Espagne","spain":"Espagne",
  "italie":"Italie","italy":"Italie","allemagne":"Allemagne","germany":"Allemagne","portugal":"Portugal",
  "pays-bas":"Pays-Bas","netherlands":"Pays-Bas","écosse":"Écosse","ecosse":"Écosse","scotland":"Écosse",
  "norvège":"Norvège","norvege":"Norvège","norway":"Norvège","danemark":"Danemark","denmark":"Danemark",
  "turquie":"Turquie","turkey":"Turquie","belgique":"Belgique","belgium":"Belgique","autriche":"Autriche",
  "austria":"Autriche","suisse":"Suisse","switzerland":"Suisse","grèce":"Grèce","grece":"Grèce","greece":"Grèce",
  "brésil":"Brésil","bresil":"Brésil","brazil":"Brésil","argentine":"Argentine","argentina":"Argentine",
  "mexique":"Mexique","mexico":"Mexique","japon":"Japon","japan":"Japon",
  "états-unis":"États-Unis","etats-unis":"États-Unis","usa":"États-Unis","united states":"États-Unis",
};
function _normLeague(s) {
  return String(s || "").trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
function countryFr(name) {
  if (!name) return null;
  return COUNTRY_FR[_normLeague(name)] || String(name).trim();
}
function leagueCountryLine(leg, match) {
  if (leg && leg.leagueLabel) return leg.leagueLabel;
  const lid = (leg && (leg.leagueId || leg.league_id)) || (match && (match.leagueId || match.league_id));
  const known = lid != null ? LEAGUE_BY_ID[lid] : null;
  let nom = known ? known[0] : null;
  let pays = known ? known[1] : null;
  const rawLeague = (leg && leg.league) || (match && match.league) || "";
  const rawCountry = (leg && leg.country) || (match && match.country) || "";
  if (!nom) nom = LEAGUE_ALIAS[_normLeague(rawLeague)] || rawLeague || "Championnat";
  if (!pays) pays = countryFr(rawCountry);
  return pays ? `${nom} – ${pays}` : nom;
}
function formatDay(iso) {
  const s = String(iso || "");
  if (s.length >= 10 && s[4] === "-") return `${s.slice(8,10)}/${s.slice(5,7)}`;
  return "";
}
function formatHour(t) {
  const s = String(t || "").trim();
  if (!s || s === "n.d." || s === "—") return "";
  const m = s.match(/^(\d{1,2})[hH:](\d{2})$/) || s.match(/^(\d{1,2})h$/i);
  if (m) return `${parseInt(m[1],10)}h${m[2] || "00"}`;
  return s.replace(":", "h");
}
function legMetaLine(leg, match) {
  const label = leagueCountryLine(leg, match);
  const date = formatDay((leg && leg.date) || (match && (match.date || (match.kickoffIso || "").slice(0,10))));
  const time = formatHour((leg && (leg.time || leg.kickoffParis)) || (match && match.kickoffParis));
  const when = [date, time].filter(Boolean).join(" ");
  return when ? `${label} · ${when}` : label;
}

const SHORT_PICK = {
  "1":"1","2":"2","X":"X","1X":"1X","X2":"X2","12":"12",
  "O0.5":"+0,5","O1.5":"+1,5","O2.5":"+2,5","O3.5":"+3,5",
  "U0.5":"-0,5","U1.5":"-1,5","U2.5":"-2,5","U3.5":"-3,5",
  "BTTS":"BTTS Oui","BTTS_YES":"BTTS Oui","BTTS YES":"BTTS Oui",
  "BTTSN":"BTTS Non","BTTS_NO":"BTTS Non","BTTS NO":"BTTS Non",
};
function shortPick(leg) {
  if (leg.shortPick) return leg.shortPick;
  const m = (leg.market || "").trim();
  return SHORT_PICK[m] || SHORT_PICK[m.toUpperCase()] || (leg.pick || m || "—");
}
function legMatchLabel(leg) {
  if (leg.home && leg.away) return `${leg.home} – ${leg.away}`;
  return leg.match || leg.label || "—";
}

function ticketHTML(t) {
  const legs = t.legs.map((leg) => {
    const match = matchById(leg.matchId);
    const official = officialLegStatus("ticket", t.id, leg.matchId);
    const st = official || (match ? settle(leg.market, match.score, match.status, leg.pick) : "pending");
    return { ...leg, st, match };
  });
  const officialOverall = officialBundleStatus("ticket", t.id);
  const lost = legs.some((l) => l.st === "lost");
  const won = legs.every((l) => l.st === "won");
  const unverified = legs.some((l) => l.st === "unverified") && !lost && !legs.some((l) => l.st === "pending");
  const overall = officialOverall || (lost ? "lost" : won ? "won" : unverified ? "unverified" : "pending");
  const rows = legs.map((l) => `
    <div class="leg leg-clean">
      <div class="leg-body">
        <span class="leg-meta">${esc(legMetaLine(l, l.match))}</span>
        <strong>${esc(legMatchLabel(l))}</strong>
      </div>
      <span class="pick-short">${esc(shortPick(l))}</span>
      <span class="odds">${esc(fmtOdds(l.odds))}</span>
    </div>`).join("");
  const risky = t.risky ? `<span class="risk-pill">RISQUÉ</span>` : "";
  return `<article class="card ticket${t.risky ? " risky" : ""}">
    <div class="ticket-top">
      <div>
        <h3>${esc(t.title)}</h3>
        ${risky}
      </div>
      <div style="text-align:right">
        <div class="tot">${esc(fmtOdds(t.totalOdds))}</div>
      </div>
    </div>
    ${rows}
  </article>`;
}


function parisTime(t) {
  if (!t || t === "n.d.") return "Heure : non disponible";
  return String(t).replace(":", "h") + " · Paris";
}

function tipHTML(tip) {
  if (!tip || !(tip.legs || []).length) {
    return `<div class="empty"><strong>Pas de Top Tip IA</strong>Aucune sélection avec une cote relevée n'était disponible pour aujourd'hui. Aucun chiffre n'a été inventé.</div>`;
  }
  const legs = tip.legs.map((leg) => {
    const match = matchById(leg.matchId);
    const official = officialLegStatus("topTip", null, leg.matchId);
    const st = official || (match ? settle(leg.market, match.score, match.status, leg.pick) : "pending");
    const flag = FLAGS[(match && match.countryCode) || leg.countryCode] || "🏳️";
    const league = leagueCountryLine(leg, match);
    const when = legMetaLine(Object.assign({}, leg, { time: leg.time || (match && match.kickoffParis) }), match);
    let scoreBit = "";
    if (match && match.score && match.score.home != null) {
      const live = isLive(match);
      scoreBit = `<span class="${live ? "score live" : "score"}" style="font-size:1rem;margin-left:6px">${esc(match.score.home)}–${esc(match.score.away)}</span>
        <span class="status ${live ? "live" : (match.status === "FT" ? "ft" : "")}">${esc(statusLabel(match))}</span>`;
    }
    return `<article class="card tip-leg">
      <p class="when">${esc(when)} · Paris</p>
      <p class="teams-line">${esc(leg.home)} – ${esc(leg.away)} ${scoreBit}</p>
      <p class="comp"><span class="flag">${flag}</span> ${esc(league)}</p>
      <div class="pick-row">
        <span class="badge">${esc(pickBadge({ market: leg.market, label: leg.pick }))}</span>
        <span class="odds">${esc(fmtOdds(leg.odds))}</span>
        <span class="conf ${confClass(leg.confidence)}">${esc(leg.confidence || "")}</span>
        <span class="tag ${st}">${tagLabel(st)}</span>
      </div>
      <p class="explain">${esc(leg.explanation || "Justification non disponible.")}</p>
      ${leg.consensusScore != null ? `<div class="consensus">Consensus ${esc(String(leg.consensusScore))}</div>` : ""}
    </article>`;
  }).join("");
  const officialOverall = officialBundleStatus("topTip");
  const lost = (tip.legs || []).some((leg) => {
    const match = matchById(leg.matchId);
    const st = officialLegStatus("topTip", null, leg.matchId) || (match && settle(leg.market, match.score, match.status, leg.pick));
    return st === "lost";
  });
  const won = (tip.legs || []).every((leg) => {
    const match = matchById(leg.matchId);
    const st = officialLegStatus("topTip", null, leg.matchId) || (match && settle(leg.market, match.score, match.status, leg.pick));
    return st === "won";
  });
  const overall = officialOverall || (lost ? "lost" : won ? "won" : "pending");
  return `<section class="tip-hero">
      <p class="tip-kicker">Analyse IA</p>
      <h2>${esc(tip.title || "Top Tip IA du jour")}</h2>
      <div class="tip-total-row">
        <div class="tip-total"><span>Cote totale</span>${esc(fmtOdds(tip.totalOdds))}</div>
        <div class="tip-pill">${esc(tip.subtitle || "")}<br>Confiance : ${esc(tip.confidence || "n.d.")}<br><span class="tag ${overall}">${tagLabel(overall)}</span></div>
      </div>
      <p class="tip-method">${esc(tip.method || "")}</p>
    </section>
    ${legs}`;
}

function filteredMatches() {

  let list = state.data.matches || [];
  if (state.tab === "top") list = list.filter((m) => m.isTop && m.prediction);
  else if (state.tab === "live") list = list.filter(isLive);
  else if (state.tab === "fav") list = list.filter((m) => state.favs.has(m.id));
  if (state.filter && state.filter !== "all") {
    list = list.filter((m) => `${m.country} · ${m.league}` === state.filter || m.country === state.filter || m.league === state.filter);
  }
  const q = state.query.trim().toLowerCase();
  if (q) {
    list = list.filter((m) =>
      [m.home, m.away, m.league, m.country, m.round, m.prediction && m.prediction.label]
        .filter(Boolean).join(" ").toLowerCase().includes(q)
    );
  }
  const order = { LIVE: 0, HT: 1, NS: 2, SCHED: 2, FT: 3 };
  return [...list].sort((a, b) => {
    const pa = a.prediction ? 0 : 1;
    const pb = b.prediction ? 0 : 1;
    if (pa !== pb) return pa - pb;
    const da = order[a.status] ?? 9;
    const db = order[b.status] ?? 9;
    if (da !== db) return da - db;
    return String(a.kickoffIso || a.kickoffParis || "").localeCompare(String(b.kickoffIso || b.kickoffParis || ""));
  });
}

function uniqueFilters() {
  const set = new Map();
  for (const m of state.data.matches || []) {
    const key = m.league ? `${m.country} · ${m.league}` : m.country;
    if (!set.has(key)) set.set(key, (FLAGS[m.countryCode] || "") + " " + key);
  }
  return [...set.entries()].sort((a, b) => a[0].localeCompare(b[0], "fr"));
}

function renderFilters() {
  const box = $("#filter-chips");
  const items = [["all", "Tous"], ...uniqueFilters()];
  box.innerHTML = items.map(([k, lab]) =>
    `<button class="chip ${state.filter === k ? "active" : ""}" data-filter="${esc(k)}">${esc(lab)}</button>`
  ).join("");
}

function rgHTML() {
  const r = state.data.responsibleGambling || {};
  return `<aside class="rg"><strong>${esc(r.title || "18+ uniquement.")}</strong> ${esc(r.text || "")} ${esc(r.help || "")}</aside>`;
}

function bannerHTML() {
  const n = state.data;
  const long = [n.scoresNote, n.sourcesNote, n.context].filter(Boolean).join("\n\n");
  return `<aside class="banner">Scores figés à l'heure de relève indiquée · cotes du matin, non inventées.
    <button class="method-toggle" id="toggle-sources" type="button">Sources et méthode</button>
    <div class="details" id="sources-box">${esc(long).replace(/\n/g, "<br>")}</div>
  </aside>`;
}

function fmtRate(c) {
  if (!c || c.winRate == null) return "n.d.";
  return String(c.winRate).replace(".", ",") + " %";
}

function countsLine(c) {
  if (!c) return "Pas encore de bilan.";
  return `${c.won} gagné${c.won > 1 ? "s" : ""} · ${c.lost} perdu${c.lost > 1 ? "s" : ""} · ${c.pending} en attente · ${c.unverified} non vérifié${c.unverified > 1 ? "s" : ""}`;
}

function alertHTML() {
  // Un lien direct vers un jour (ex. ?jour=2026-11-26) affiche le calendrier, pas le bandeau.
  if (new URLSearchParams(location.search).has("jour")) return "";
  const items = state.newResults || [];
  if (!items.length) return "";
  const lis = items.slice(0, 8).map((it) => `<li>${esc(it.label)}</li>`).join("");
  const more = items.length > 8 ? `<li>… et ${items.length - 8} autre${items.length - 8 > 1 ? "s" : ""}</li>` : "";
  const canAsk = typeof Notification !== "undefined" && Notification.permission === "default";
  return `<aside class="alert-results" id="results-alert">
    <strong>Nouveaux résultats</strong>
    <ul>${lis}${more}</ul>
    <div class="alert-actions">
      <button type="button" id="btn-see-results">Voir les résultats</button>
      ${canAsk ? `<button type="button" class="secondary" id="btn-enable-notif">Activer les notifications</button>` : ""}
      <button type="button" class="secondary" id="btn-dismiss-alert">OK</button>
    </div>
  </aside>`;
}

function resultsDates() {
  const fromRes = Object.keys((state.results && state.results.days) || {});
  const all = new Set([...(state.datesWithData || []), ...fromRes]);
  if (state.date) all.add(state.date);
  return [...all].sort();
}

function parisToday() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
}

function ensureCalState() {
  const dates = resultsDates();
  const fallback = state.calSelected || state.date || dates[dates.length - 1] || parisToday();
  if (!state.calYear || !state.calMonth) {
    const [y, m] = fallback.split("-").map(Number);
    state.calYear = y;
    state.calMonth = m;
  }
  const prefix = `${state.calYear}-${String(state.calMonth).padStart(2, "0")}`;
  const inMonth = dates.filter((d) => d.startsWith(prefix));
  if (state.calSelected && !state.calSelected.startsWith(prefix)) {
    state.calSelected = inMonth[inMonth.length - 1] || null;
  } else if (!state.calSelected) {
    state.calSelected = inMonth[inMonth.length - 1] || null;
  }
}

function shiftCalMonth(delta) {
  let y = state.calYear, m = state.calMonth + delta;
  if (m < 1) { m = 12; y -= 1; }
  if (m > 12) { m = 1; y += 1; }
  state.calYear = y;
  state.calMonth = m;
  const prefix = `${y}-${String(m).padStart(2, "0")}`;
  const inMonth = resultsDates().filter((d) => d.startsWith(prefix));
  state.calSelected = inMonth[inMonth.length - 1] || null;
  render();
  const cal = document.getElementById("results-calendar");
  if (cal) cal.scrollIntoView({ block: "start" });
}

function dayRecord(iso) {
  return (state.results && state.results.days && state.results.days[iso]) || null;
}

function ticketShort(ticket, ultraIndex) {
  if ((ticket.kind || "") === "grosse-cote") return "Grosse cote";
  return "Ultra-safe " + ultraIndex;
}

function ticketDots(day) {
  const tickets = (day && day.tickets) || [];
  let ultra = 0;
  return tickets.map((t) => {
    const isGc = (t.kind || "") === "grosse-cote";
    if (!isGc) ultra += 1;
    const label = isGc ? "Grosse cote" : "Ultra-safe " + ultra;
    return { status: t.status || "pending", label, title: t.title || label };
  });
}

function addCount(c, st) {
  if (st && st in c) c[st] += 1;
}

function withRate(c) {
  c.settled = c.won + c.lost;
  c.winRate = c.settled ? Math.round((1000 * c.won) / c.settled) / 10 : null;
  return c;
}

function monthStats(year, month) {
  const prefix = `${year}-${String(month).padStart(2, "0")}`;
  const empty = () => ({ won: 0, lost: 0, pending: 0, unverified: 0, settled: 0, winRate: null });
  const tip = empty(), tickets = empty(), ultra = empty(), gc = empty();
  const days = Object.values((state.results && state.results.days) || {}).filter((d) => (d.date || "").startsWith(prefix));
  for (const d of days) {
    if (d.topTip && d.topTip.status) addCount(tip, d.topTip.status);
    for (const t of d.tickets || []) {
      addCount(tickets, t.status);
      if ((t.kind || "") === "grosse-cote") addCount(gc, t.status);
      else addCount(ultra, t.status);
    }
  }
  return {
    days: days.length,
    tip: withRate(tip),
    tickets: withRate(tickets),
    ultra: withRate(ultra),
    gc: withRate(gc),
  };
}

function legDetailRow(leg) {
  const mark = leg.status === "won" ? "✅" : leg.status === "lost" ? "❌" : "";
  return `<div class="results-row">
    <div class="left">
      <strong>${esc(leg.home || "")} – ${esc(leg.away || "")}</strong>${leg.scoreText ? `<span class="score-mini">${esc(leg.scoreText)}</span>` : ""}${mark ? `<span class="mark">${mark}</span>` : ""}
      <div class="muted">${esc(leg.pick || "Sélection non indiquée")} · cote ${esc(fmtOdds(leg.odds))}</div>
    </div>
    <span class="tag ${esc(leg.status || "pending")}">${tagLabel(leg.status)}</span>
  </div>`;
}

function bundleDetailHTML(title, bundle, kicker) {
  if (!bundle) return "";
  const legs = (bundle.legs || []).map(legDetailRow).join("");
  const bits = [];
  if (bundle.won != null) bits.push(bundle.won + " gagnante" + (bundle.won > 1 ? "s" : ""));
  if (bundle.lost != null) bits.push(bundle.lost + " perdante" + (bundle.lost > 1 ? "s" : ""));
  if (bundle.pending) bits.push(bundle.pending + " en attente");
  if (bundle.unverified) bits.push(bundle.unverified + " non vérifiée" + (bundle.unverified > 1 ? "s" : ""));
  bits.push("cote " + fmtOdds(bundle.totalOdds));
  return `<article class="card results-day">
    <div class="results-row" style="border-top:0;padding-top:0">
      <div class="left">
        ${kicker ? `<div class="muted">${esc(kicker)}</div>` : ""}
        <h3 style="margin:0">${esc(title)}</h3>
        <div class="muted">${esc(bits.join(" · "))}</div>
      </div>
      <span class="tag ${esc(bundle.status || "pending")}">${tagLabel(bundle.status)}</span>
    </div>
    ${legs || "<p class='muted'>Aucune sélection.</p>"}
  </article>`;
}

function selectedDayHTML(iso) {
  if (!iso) {
    return `<div class="empty"><strong>Aucun jour sélectionné</strong>Touche un jour coloré pour voir le détail des pronos.</div>`;
  }
  const day = dayRecord(iso);
  const label = (day && day.dateLabel) || iso;
  if (!day) {
    return `<article class="card results-day" id="cal-day-detail"><h3>${esc(label)}</h3><p class="muted">Pas de résultat vérifié pour cette date.</p></article>`;
  }
  let ultra = 0;
  const tickets = (day.tickets || []).map((t) => {
    if ((t.kind || "") !== "grosse-cote") ultra += 1;
    const title = (t.kind || "") === "grosse-cote" ? (t.title || "Grosse cote") : (t.title || ticketShort(t, ultra));
    const kicker = (t.kind || "") === "grosse-cote" ? "Ticket Grosse cote" : "Ticket ultra-safe " + ultra;
    return bundleDetailHTML(title, t, kicker);
  }).join("");
  return `<div id="cal-day-detail">
    <p class="section-title">Détail du ${esc(label)}</p>
    ${bundleDetailHTML(day.topTip && day.topTip.title || "Top Tip IA", day.topTip, "Top Tip IA")}
    ${tickets}
  </div>`;
}

function resultsCalendarHTML() {
  ensureCalState();
  const y = state.calYear, mo = state.calMonth;
  const months = "janvier,février,mars,avril,mai,juin,juillet,août,septembre,octobre,novembre,décembre".split(",");
  const dows = ["L", "M", "M", "J", "V", "S", "D"];
  const first = new Date(Date.UTC(y, mo - 1, 1));
  const startDow = first.getUTCDay();
  const daysIn = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const offset = (startDow + 6) % 7;
  const prefix = `${y}-${String(mo).padStart(2, "0")}`;
  const today = parisToday();
  let cells = dows.map((d) => `<div class="dow">${d}</div>`).join("");
  for (let i = 0; i < offset; i++) cells += `<div></div>`;
  for (let d = 1; d <= daysIn; d++) {
    const iso = `${prefix}-${String(d).padStart(2, "0")}`;
    const rec = dayRecord(iso);
    const has = !!rec || (state.datesWithData || []).includes(iso);
    const tipSt = rec && rec.topTip ? rec.topTip.status : (has ? "pending" : "");
    const cls = ["res-cal-day", has ? "has" : "", tipSt ? "tip-" + tipSt : "", iso === state.calSelected ? "selected" : "", iso === today ? "today" : ""].filter(Boolean).join(" ");
    const dots = ticketDots(rec).map((x) => `<i class="dot ${esc(x.status)}" title="${esc(x.label + " : " + tagLabel(x.status))}"></i>`).join("");
    const aria = has
      ? `${d} ${months[mo - 1]} : Top Tip ${tagLabel(tipSt || "pending")}`
      : `${d} ${months[mo - 1]} : pas de prono`;
    cells += `<button type="button" class="${cls}" data-cal-day="${iso}" ${has ? "" : "disabled"} aria-label="${esc(aria)}" aria-pressed="${iso === state.calSelected ? "true" : "false"}">
      <span class="num">${d}</span>
      <span class="dots">${dots}</span>
    </button>`;
  }
  const ms = monthStats(y, mo);
  return `<article class="card cal-month" id="results-calendar">
    <div class="cal-nav">
      <button type="button" data-cal-nav="prev" aria-label="Mois précédent">‹</button>
      <h2>${esc(months[mo - 1])} ${y}</h2>
      <button type="button" data-cal-nav="next" aria-label="Mois suivant">›</button>
    </div>
    <div class="res-cal-grid">${cells}</div>
    <div class="cal-legend">
      <span><i class="swatch tip-won"></i> Top Tip gagné</span>
      <span><i class="swatch tip-lost"></i> Top Tip perdu</span>
      <span><i class="swatch tip-pending"></i> En attente / non vérifié</span>
      <span>Pastilles : tickets ultra-safe 1, 2, 3 puis Grosse cote</span>
    </div>
  </article>
  <p class="section-title">Résumé de ${esc(months[mo - 1])} ${y}</p>
  <div class="stat-grid">
    <div class="stat-card"><h3>Top Tip</h3><div class="big">${esc(fmtRate(ms.tip))}</div><p>${esc(countsLine(ms.tip))}</p></div>
    <div class="stat-card"><h3>Tous les tickets</h3><div class="big">${esc(fmtRate(ms.tickets))}</div><p>${esc(countsLine(ms.tickets))}</p></div>
    <div class="stat-card"><h3>Tickets ultra-safe</h3><div class="big">${esc(fmtRate(ms.ultra))}</div><p>${esc(countsLine(ms.ultra))}</p></div>
    <div class="stat-card"><h3>Grosse cote</h3><div class="big">${esc(fmtRate(ms.gc))}</div><p>${esc(countsLine(ms.gc))}</p></div>
  </div>`;
}

function resultsHTML() {
  const res = state.results;
  if (!res) {
    return `<div class="empty"><strong>Résultats indisponibles</strong>Le suivi n'a pas encore été publié.</div>` + rgHTML();
  }
  let updated = "";
  if (res.updatedAt) {
    try {
      updated = "Mis à jour le " + new Date(res.updatedAt).toLocaleString("fr-FR", {
        timeZone: "Europe/Paris", day: "numeric", month: "long", year: "numeric",
        hour: "2-digit", minute: "2-digit",
      }) + " (heure de Paris)";
    } catch (_) {
      updated = "Mis à jour le " + res.updatedAt + " (heure de Paris)";
    }
  }
  const s = res.summary || {};
  const notif = (typeof Notification !== "undefined" && Notification.permission === "default")
    ? `<div class="notif-card"><strong>Alertes sur le téléphone</strong><p class="muted" style="margin:4px 0 0">Autorise les notifications pour être prévenu à l'ouverture de l'appli quand de nouveaux résultats arrivent (pas d'envoi en arrière-plan).</p><button type="button" id="btn-enable-notif">Activer les notifications</button></div>`
    : "";
  ensureCalState();
  return `<p class="section-title">Calendrier des résultats</p>
    ${resultsCalendarHTML()}
    ${selectedDayHTML(state.calSelected)}
    ${notif}
    <p class="section-title">Bilan depuis le début</p>
    <div class="stat-grid">
      <div class="stat-card"><h3>Top Tip (combinés)</h3><div class="big">${esc(fmtRate(s.topTipTickets))}</div><p>${esc(countsLine(s.topTipTickets))}</p></div>
      <div class="stat-card"><h3>Sélections Top Tip</h3><div class="big">${esc(fmtRate(s.topTipLegs))}</div><p>${esc(countsLine(s.topTipLegs))}</p></div>
      <div class="stat-card"><h3>Tickets ultra-safe</h3><div class="big">${esc(fmtRate(s.ultraSafeTickets))}</div><p>${esc(countsLine(s.ultraSafeTickets))}</p></div>
      <div class="stat-card"><h3>Tickets Grosse cote</h3><div class="big">${esc(fmtRate(s.grosseCoteTickets))}</div><p>${esc(countsLine(s.grosseCoteTickets))}</p></div>
    </div>
    <p class="muted" style="font-size:.75rem;margin:0 0 10px">${esc(updated)}. ${esc(res.sourceNote || "")}</p>
    ${rgHTML()}`;
}

function markResultsSeen() {
  if (!state.results) return;
  localStorage.setItem(SEEN_KEY, JSON.stringify(settledFingerprint(state.results)));
  state.newResults = [];
}

function settledFingerprint(results) {
  const bits = [];
  const days = (results && results.days) || {};
  for (const date of Object.keys(days)) {
    const day = days[date];
    const labelDate = (day.dateLabel || date);
    if (day.topTip && ["won", "lost", "unverified"].includes(day.topTip.status)) {
      bits.push({
        key: `${date}|topTip|${day.topTip.status}`,
        label: `${labelDate} — Top Tip IA : ${tagLabel(day.topTip.status)}`,
      });
    }
    for (const t of day.tickets || []) {
      if (["won", "lost", "unverified"].includes(t.status)) {
        bits.push({
          key: `${date}|${t.id}|${t.status}`,
          label: `${labelDate} — ${t.title} : ${tagLabel(t.status)}`,
        });
      }
    }
  }
  bits.sort((a, b) => a.key.localeCompare(b.key));
  return bits;
}

function computeNewResults(results) {
  let prev = [];
  try { prev = JSON.parse(localStorage.getItem(SEEN_KEY) || "[]"); } catch (_) { prev = []; }
  const prevSet = new Set(Array.isArray(prev) ? prev.map((x) => (typeof x === "string" ? x : x.key)) : []);
  return settledFingerprint(results).filter((x) => !prevSet.has(x.key));
}

async function requestNotifPermission() {
  if (!("Notification" in window)) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  try {
    const perm = await Notification.requestPermission();
    return perm === "granted";
  } catch (_) {
    return false;
  }
}

async function notifyNewResults(items) {
  if (!items.length || !("Notification" in window) || Notification.permission !== "granted") return;
  const body = items.slice(0, 4).map((x) => x.label).join("\n") + (items.length > 4 ? `\n… et ${items.length - 4} autres` : "");
  const title = items.length === 1 ? "Nouveau résultat" : `${items.length} nouveaux résultats`;
  const payload = { type: "NOTIFY_RESULTS", title, body, url: "./?tab=results" };
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg && reg.active) {
      reg.active.postMessage(payload);
      return;
    }
  } catch (_) { /* repli ci-dessous */ }
  try {
    new Notification(title, { body, icon: "icons/icon-192.png", tag: "toppronos-results" });
  } catch (_) { /* ignore */ }
}

function goToResults() {
  state.tab = "results";
  $$(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.tab === "results"));
  render();
  window.scrollTo(0, 0);
}



function liveMatchCount() {
  if (state.live && Array.isArray(state.live.matches)) {
    return state.live.matches.filter((m) => m.status === "LIVE" || m.status === "HT").length;
  }
  return ((state.data && state.data.matches) || []).filter(isLive).length;
}

function updateLiveChip() {
  const chip = $("#live-count");
  if (!chip) return;
  const liveN = liveMatchCount();
  if (liveN) {
    chip.hidden = false;
    const txt = $("#live-count-txt");
    if (txt) txt.textContent = `${liveN} en direct`;
  } else chip.hidden = true;
}

function liveConfClass(c) {
  return confClass(c);
}

function liveStatRow(stats) {
  if (!stats) return "";
  const order = [
    ["possession", "Possession", "%"],
    ["shotsOnTarget", "Tirs cadrés", ""],
    ["shotsTotal", "Tirs", ""],
    ["xg", "xG", ""],
    ["dangerousAttacks", "Att. dang.", ""],
    ["corners", "Corners", ""],
    ["yellowCards", "Jaunes", ""],
    ["redCards", "Rouges", ""],
  ];
  const cells = [];
  for (const [key, label, suffix] of order) {
    const v = stats[key];
    if (!v || (v.home == null && v.away == null)) continue;
    const h = v.home == null ? "–" : String(v.home).replace(".", ",");
    const a = v.away == null ? "–" : String(v.away).replace(".", ",");
    cells.push(`<div class="live-stat"><span class="live-stat-l">${esc(label)}</span><span>${esc(h)}${suffix ? esc(suffix) : ""} – ${esc(a)}${suffix ? esc(suffix) : ""}</span></div>`);
  }
  return cells.length ? `<div class="live-stats">${cells.join("")}</div>` : "";
}

function liveEventsRow(events) {
  const evs = (events || []).filter((e) => ["goal", "own-goal", "penalty", "red", "yellow-red", "yellow"].includes(e.type));
  if (!evs.length) return "";
  const icon = (t) => t === "red" || t === "yellow-red" ? "🟥" : t === "yellow" ? "🟨" : "⚽";
  const items = evs.map((e) => {
    const mn = e.minuteLabel || (e.minute != null ? e.minute : "?");
    const who = e.player || "";
    const kind = e.type === "own-goal" ? "CSC" : e.type === "penalty" ? "Pén." : "";
    return `<li>${icon(e.type)} ${esc(String(mn))}ʹ ${esc(who)}${kind ? " (" + esc(kind) + ")" : ""}</li>`;
  }).join("");
  return `<ul class="live-events">${items}</ul>`;
}

function liveSuggestions(list) {
  if (!list || !list.length) return "";
  return `<div class="live-sugs">${list.map((s) => `
    <div class="live-sug">
      <div class="live-sug-top">
        <span class="live-sug-lab">${esc(s.label || "")}</span>
        <span class="conf ${liveConfClass(s.confidence)}">${esc(s.confidence || "")}</span>
      </div>
      <p class="explain">${esc(s.reason || "")}</p>
    </div>`).join("")}</div>`;
}

function livePicks(picks) {
  if (!picks || !picks.length) return "";
  return `<div class="live-picks">${picks.map((p) => {
    const src = p.source === "topTip" ? "Top Tip" : (p.bundleTitle || "Ticket");
    return `<div class="pick-row compact">
      <span class="badge">${esc(src)}</span>
      <span>${esc(p.label || "")}</span>
      ${p.odds != null ? `<span class="odds">${esc(fmtOdds(p.odds))}</span>` : ""}
      <span class="tag ${esc(p.status || "pending")}">${tagLabel(p.status || "pending")}</span>
    </div>`;
  }).join("")}</div>`;
}

function liveCardHTML(m, upcoming) {
  const flag = FLAGS[m.countryCode] || "🏳️";
  const live = m.status === "LIVE" || m.status === "HT";
  const hasScore = m.score && m.score.home != null;
  const scoreTxt = hasScore ? `${m.score.home}–${m.score.away}` : (m.kickoffParis ? m.kickoffParis : "—");
  const ht = m.htScore && m.htScore.home != null ? `MT ${m.htScore.home}–${m.htScore.away}` : "";
  const league = [m.country, m.league].filter(Boolean).join(" · ");
  const statusTxt = m.stateLabel || statusLabel(m);
  return `<article class="card live-card${upcoming ? " upcoming" : ""}">
    <div class="card-head">
      <span class="flag">${flag}</span>
      <span class="league">${esc(league)}</span>
    </div>
    <div class="teams">
      <div class="team">${esc(m.home)}</div>
      <div class="score-box">
        <div class="${hasScore && live ? "score live" : "score"}">${esc(String(scoreTxt))}</div>
        <div class="meta-score">${esc(ht)}</div>
        <div class="status ${live ? "live" : (m.status === "FT" ? "ft" : "")}">${esc(statusTxt)}</div>
      </div>
      <div class="team away">${esc(m.away)}</div>
    </div>
    ${liveStatRow(m.stats)}
    ${liveEventsRow(m.events)}
    ${livePicks(m.picks)}
    ${upcoming ? "" : liveSuggestions(m.suggestions)}
  </article>`;
}

function liveBundleHTML(title, bundles) {
  if (!bundles || !bundles.length) return "";
  const cards = bundles.map((b) => {
    const rows = (b.legs || []).map((l) => {
      const cov = l.covered ? "" : " · hors abonnement";
      const sc = l.score && l.score.home != null ? ` ${l.score.home}–${l.score.away}` : "";
      return `<div class="leg">
        <span class="time">${esc(l.matchStatus === "LIVE" && l.minute != null ? l.minute + "ʹ" : (l.matchStatus || ""))}</span>
        <span><strong>${esc(l.label || "")}${esc(sc)}</strong><br><span class="pick">${esc(l.pick || "")}${esc(cov)}</span></span>
        <span class="odds">${l.odds != null ? esc(fmtOdds(l.odds)) : ""}</span>
        <span class="tag ${esc(l.status || "pending")}">${tagLabel(l.status || "pending")}</span>
      </div>`;
    }).join("");
    return `<article class="card ticket">
      <div class="ticket-top">
        <div><h3>${esc(b.title || title)}</h3></div>
        <div style="text-align:right">
          ${b.totalOdds != null ? `<div class="tot">${esc(fmtOdds(b.totalOdds))}</div>` : ""}
          <span class="tag ${esc(b.status || "pending")}">${tagLabel(b.status || "pending")}</span>
        </div>
      </div>
      ${rows}
    </article>`;
  }).join("");
  return `<p class="section-title">${esc(title)}</p>${cards}`;
}

function liveUpdatedLabel() {
  const raw = state.live && state.live.generatedAt;
  if (!raw) return "";
  try {
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return "";
    const fmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" });
    return `Mis à jour à ${fmt.format(d).replace(":", "h")} (heure de Paris)`;
  } catch (_) {
    return "";
  }
}

function liveSignalsHTML(signals, note) {
  if (!signals || !signals.length) return "";
  const cards = signals.map((s) => {
    const sc = s.score && s.score.home != null ? `${s.score.home}–${s.score.away}` : "–";
    const mn = s.status === "HT" ? "MT" : (s.minute != null ? `${s.minute}ʹ` : "");
    const pair = `${s.home || ""} – ${s.away || ""}`.replace(/^ – | – $/g, "");
    return `<div class="live-signal">
      <div class="live-sug-top">
        <span class="live-sug-lab">${esc(s.label || "")}</span>
        <span class="conf ${liveConfClass(s.confidence)}">${esc(s.confidence || "")}</span>
      </div>
      <div class="live-signal-meta">${esc(pair)}${mn ? " · " + esc(mn) : ""} · ${esc(sc)}</div>
      <p class="explain">${esc(s.reason || "")}</p>
    </div>`;
  }).join("");
  const disclaimer = `<p class="muted live-signal-note">Cote live non fournie : vérifie chez ton bookmaker, ne joue que si la cote est ≥ 1,30. Ce n’est pas un gain assuré.</p>`;
  const extra = note ? `<p class="muted live-signal-note">${esc(note)}</p>` : "";
  return `<p class="section-title">Opportunités live · ${signals.length}</p>${disclaimer}${cards}${extra}`;
}

function liveHTML() {
  const live = state.live;
  const alert = alertHTML();
  if (!live) {
    return alert + apkBannerHTML() + `<div class="empty"><strong>Suivi en direct indisponible</strong>Les données live n’ont pas encore été publiées. Réouvrez l’onglet un peu plus tard.</div>` + rgHTML();
  }
  const matches = live.matches || [];
  const upcoming = live.upcoming || [];
  const updated = liveUpdatedLabel();
  const note = live.planNote ? `<p class="muted live-plan">${esc(live.planNote)}</p>` : "";
  let body = liveSignalsHTML(live.signals, live.signalsNote);
  if (!matches.length) {
    const reason = live.emptyReason || "Aucun match en direct parmi les championnats couverts par votre abonnement.";
    body += `<div class="empty"><strong>Aucun match en direct</strong>${esc(reason)}</div>`;
  } else {
    body += `<p class="section-title">En direct · ${matches.length}</p>` + matches.map((m) => liveCardHTML(m, false)).join("");
  }
  if (upcoming.length) {
    body += `<p class="section-title">À venir aujourd’hui · ${upcoming.length}</p>` + upcoming.map((m) => liveCardHTML(m, true)).join("");
  }
  body += liveBundleHTML("Top Tip en direct", live.tipStatus);
  body += liveBundleHTML("Tickets en direct", live.ticketStatus);
  if (updated) body += `<p class="muted live-updated">${esc(updated)}</p>`;
  body += note;
  return alert + apkBannerHTML() + body + rgHTML();
}

async function loadLive() {
  try {
    const res = await fetch("data/live.json", { cache: "no-cache" });
    if (!res.ok) return;
    state.live = await res.json();
  } catch (_) {
    state.live = state.live || null;
  }
}


const ANDROID_APK_URL = "https://github.com/Bnorj/top-pronos/releases/latest/download/TopPronos.apk";

function isStandaloneApp() {
  return window.matchMedia("(display-mode: standalone)").matches
    || window.matchMedia("(display-mode: fullscreen)").matches
    || !!window.navigator.standalone;
}

function apkBannerHTML() {
  if (isStandaloneApp()) return "";
  return `<div class="apk-banner" id="apk-banner">
    <div>
      <strong>Appli Android</strong>
      <p>Installez Top Pronos sur votre téléphone (fichier APK officiel).</p>
    </div>
    <a class="apk-btn" href="${ANDROID_APK_URL}">Télécharger l’appli Android</a>
  </div>`;
}


async function loadWeek() {
  try {
    const res = await fetch("data/week.json", { cache: "no-cache" });
    if (!res.ok) { state.week = null; return; }
    state.week = await res.json();
  } catch (_) {
    state.week = null;
  }
}

function weekTicketHTML(t) {
  if (!(t.legs || []).length) return "";
  const rows = t.legs.map((l) => {
    const name = legMatchLabel(l);
    return `<div class="leg leg-clean">
      <div class="leg-body">
        <span class="leg-meta">${esc(legMetaLine(l, null))}</span>
        <strong>${esc(name)}</strong>
      </div>
      <span class="pick-short">${esc(shortPick(l))}</span>
      <span class="odds">${esc(fmtOdds(l.odds))}</span>
    </div>`;
  }).join("");
  const risky = t.risky ? `<span class="risk-pill">RISQUÉ</span>` : "";
  return `<article class="card ticket${t.risky ? " risky" : ""}">
    <div class="ticket-top">
      <div>
        <h3>${esc(t.title)}</h3>
        ${risky}
      </div>
      <div style="text-align:right">
        <div class="tot">${esc(fmtOdds(t.totalOdds))}</div>
      </div>
    </div>
    ${rows}
  </article>`;
}

function weekHTML() {
  const w = state.week;
  if (!w) {
    return `<div class="empty"><strong>Tickets de la semaine indisponibles</strong>Le fichier n’a pas encore été publié.</div>` + rgHTML();
  }
  const days = (w.overview || []).map((d) => `<div class="week-day"><strong>${esc(d.day || "")} ${esc((d.date || "").slice(8,10))}/${esc((d.date || "").slice(5,7))}</strong>${esc(String(d.analysed || 0))} analysés / ${esc(String(d.fixturesSportMonks || 0))}</div>`).join("");
  const tickets = (w.tickets || []).filter((t) => (t.legs || []).length).map(weekTicketHTML).join("");
  const scorers = (w.scorers || []).map((b) => {
    const when = b.date && b.date.length >= 10 ? `${b.date.slice(8,10)}/${b.date.slice(5,7)}` : "";
    const cote = b.odds != null ? fmtOdds(b.odds) : "à vérifier chez le bookmaker";
    return `<article class="scorer">
      <h4>${esc(b.player || "")}</h4>
      <p class="meta">${esc(when)} · ${esc(b.match || "")}</p>
      <p class="bits">Cote buteur : ${esc(cote)}</p>
    </article>`;
  }).join("");
  const rg = `<aside class="rg"><strong>18+ uniquement.</strong> ${esc(w.responsibleGambling || "18+ | Jouer comporte des risques. Joueurs Info Service 09 74 75 13 13")}</aside>`;
  return `<p class="section-title">${esc(w.weekLabel || "Semaine")}</p>
    <p class="week-note">Heure de Paris</p>
    <div class="week-days">${days}</div>
    ${tickets}
    ${scorers ? `<p class="section-title">Buteurs potentiels</p>${scorers}` : ""}
    ${rg}`;
}

function render() {
  if (!state.data) return;
  $("#date-label").textContent = state.data.dateLabel || state.data.date;
  updateLiveChip();

  renderFilters();

  const main = $("#main");
  const alert = alertHTML();
  if (state.tab === "week") {
    const label = (state.week && state.week.weekLabel) || "Semaine";
    $("#date-label").textContent = label;
    main.innerHTML = alert + apkBannerHTML() + weekHTML();
    return;
  }
  if (state.tab === "results") {
    main.innerHTML = alert + apkBannerHTML() + resultsHTML();
    return;
  }
  if (state.tab === "tip") {
    main.innerHTML = alert + apkBannerHTML() + tipHTML(state.data.topTip) + rgHTML();
    return;
  }
  if (state.tab === "tickets") {
    const tickets = state.data.tickets || [];
    main.innerHTML = alert + apkBannerHTML() + (tickets.length ? tickets.map(ticketHTML).join("") : `<div class="empty"><strong>Pas de ticket</strong>Aucun ticket pour cette date.</div>`)
      + rgHTML();
    return;
  }
  if (state.tab === "live") {
    main.innerHTML = liveHTML();
    return;
  }

  const list = filteredMatches();
  let title = "Tous les pronostics";
  if (state.tab === "tip") title = "Top Tip IA";
  if (state.tab === "live") title = "En direct";
  if (state.tab === "fav") title = "Favoris";
  const emptyMsg = {
    live: ["Aucun match en direct", "Les scores sont figés à l’heure de relève indiquée."],
    fav: ["Pas encore de favori", "Touchez l’étoile sur une carte pour l’enregistrer sur cet appareil."],
    tip: ["Pas de Top Tip IA", "Aucune sélection avec cote relevée."],
    all: ["Aucun match", "Pas de donnée pour ce filtre."],
  }[state.tab] || ["Aucun match", ""];

  const install = `<div class="install" id="install-box">
    <strong>Installer l’appli</strong>
    <p class="muted" style="margin:4px 0 0">Sur Android, téléchargez l’APK ci-dessus, ou ajoutez le site à l’écran d’accueil. Sur iPhone : bouton Partager, puis « Sur l’écran d’accueil ».</p>
    <button class="primary" id="btn-install" hidden>Installer</button>
  </div>`;

  main.innerHTML = alert + apkBannerHTML() + (state.tab === "all" ? install : "")
    + (state.tab === "all" ? bannerHTML() : "")
    + `<p class="section-title">${esc(title)} · ${list.length}</p>`
    + (list.length ? list.map(cardHTML).join("") : `<div class="empty"><strong>${esc(emptyMsg[0])}</strong>${esc(emptyMsg[1])}</div>`)
    + rgHTML();

  maybeShowInstall();
}

function maybeShowInstall() {
  const box = $("#install-box");
  if (!box) return;
  const standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
  if (!standalone) box.classList.add("open");
  if (window._deferredPrompt) {
    const btn = $("#btn-install");
    if (btn) {
      btn.hidden = false;
      btn.onclick = async () => {
        window._deferredPrompt.prompt();
        await window._deferredPrompt.userChoice;
        window._deferredPrompt = null;
        btn.hidden = true;
      };
    }
  }
}

async function loadResults() {
  try {
    const res = await fetch("data/results.json", { cache: "no-cache" });
    if (!res.ok) return;
    state.results = await res.json();
    const known = Object.keys(state.results.days || {});
    for (const d of known) {
      if (!state.datesWithData.includes(d)) state.datesWithData.push(d);
    }
    state.datesWithData.sort();
    const fresh = computeNewResults(state.results);
    state.newResults = fresh;
    if (fresh.length) notifyNewResults(fresh);
  } catch (_) {
    state.results = state.results || null;
  }
}

async function loadDate(date) {
  const url = date ? `data/predictions-${date}.json` : "data/latest.json";
  const res = await fetch(url, { cache: "no-cache" });
  if (!res.ok) throw new Error("Impossible de charger " + url);
  const raw = await res.json();
  state.date = raw.date;
  state.data = applyResultsToData(raw);
  document.title = `Top Pronos — ${state.data.dateLabel || state.data.date}`;
  render();
}

function dataUrlFor(d) { return `data/predictions-${d}.json`; }

async function discoverDates() {
  const known = new Set();
  if (state.data && state.data.date) known.add(state.data.date);
  // Probe a small window around today (Paris).
  const base = state.data && state.data.date ? new Date(state.data.date + "T12:00:00Z") : new Date();
  const tries = [];
  for (let i = -10; i <= 2; i++) {
    const x = new Date(base);
    x.setUTCDate(x.getUTCDate() + i);
    const iso = x.toISOString().slice(0, 10);
    if (iso !== state.data?.date) tries.push(iso);
  }
  await Promise.all(tries.map(async (iso) => {
    try {
      const r = await fetch(dataUrlFor(iso), { method: "HEAD", cache: "no-cache" });
      if (r.ok) known.add(iso);
    } catch (_) { /* ignore */ }
  }));
  state.datesWithData = [...known].sort();
}

function openCalendar() {
  const modal = $("#cal-modal");
  const body = $("#cal-body");
  const date = state.date || "2026-11-23";
  const [y, mo] = date.split("-").map(Number);
  const first = new Date(Date.UTC(y, mo - 1, 1));
  const startDow = first.getUTCDay(); // 0 Sun
  const daysIn = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const months = "janvier,février,mars,avril,mai,juin,juillet,août,septembre,octobre,novembre,décembre".split(",");
  const dows = ["L", "M", "M", "J", "V", "S", "D"];
  let html = `<p class="muted" style="margin:0 0 8px">${months[mo - 1]} ${y} · heure de Paris</p><div class="cal-grid">`;
  html += dows.map((d) => `<div class="dow">${d}</div>`).join("");
  const offset = (startDow + 6) % 7; // Monday first
  for (let i = 0; i < offset; i++) html += `<div></div>`;
  for (let d = 1; d <= daysIn; d++) {
    const iso = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const has = state.datesWithData.includes(iso);
    const cls = ["cal-day", has ? "has" : "", iso === date ? "active" : "", iso === state.data?.date ? "today" : ""].filter(Boolean).join(" ");
    html += `<button class="${cls}" data-iso="${iso}" ${has ? "" : "disabled"}>${d}</button>`;
  }
  html += `</div><p class="muted" style="font-size:.75rem;margin:12px 0 0">Les jours en vert ont un fichier de pronostics.</p>`;
  body.innerHTML = html;
  modal.hidden = false;
  modal.classList.add("open");
}

function closeCalendar() {
  const modal = $("#cal-modal");
  modal.classList.remove("open");
  modal.hidden = true;
}

function bind() {
  $$(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.tab = btn.dataset.tab;
      $$(".nav-item").forEach((b) => b.classList.toggle("active", b === btn));
      render();
      window.scrollTo(0, 0);
    });
  });
  $("#btn-search").addEventListener("click", () => {
    const bar = $("#search-bar");
    bar.classList.toggle("open");
    $("#filter-bar").classList.remove("open");
    if (bar.classList.contains("open")) $("#search-input").focus();
  });
  $("#btn-filter").addEventListener("click", () => {
    $("#filter-bar").classList.toggle("open");
    $("#search-bar").classList.remove("open");
  });
  $("#search-input").addEventListener("input", (e) => {
    state.query = e.target.value;
    render();
  });
  $("#filter-chips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-filter]");
    if (!b) return;
    state.filter = b.dataset.filter;
    render();
  });
  $("#main").addEventListener("click", (e) => {
    const fav = e.target.closest("[data-fav]");
    if (fav) return toggleFav(fav.dataset.fav, e);
    if (e.target.id === "toggle-sources") {
      const box = document.getElementById("sources-box");
      if (box) {
        box.classList.toggle("open");
        e.target.textContent = box.classList.contains("open") ? "Masquer les sources" : "Sources et méthode";
      }
      return;
    }
    const calNav = e.target.closest("[data-cal-nav]");
    if (calNav) {
      shiftCalMonth(calNav.dataset.calNav === "next" ? 1 : -1);
      return;
    }
    const calDay = e.target.closest("[data-cal-day]");
    if (calDay && !calDay.disabled) {
      state.calSelected = calDay.dataset.calDay;
      render();
      const el = document.getElementById("cal-day-detail");
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (e.target.id === "btn-see-results") {
      markResultsSeen();
      goToResults();
      return;
    }
    if (e.target.id === "btn-dismiss-alert") {
      markResultsSeen();
      render();
      return;
    }
    if (e.target.id === "btn-enable-notif") {
      requestNotifPermission().then((ok) => {
        if (ok && state.newResults.length) notifyNewResults(state.newResults);
        render();
      });
      return;
    }
    const open = e.target.closest("[data-open]");
    if (open) {
      const dl = document.getElementById("d-" + open.dataset.open);
      if (dl) {
        dl.classList.toggle("open");
        const isRes = open.dataset.open.startsWith("res-");
        open.textContent = dl.classList.contains("open")
          ? (isRes ? "Masquer le détail" : "Masquer le détail")
          : (isRes ? "Détail des sélections du Top Tip" : "Voir le détail");
      }
    }
  });
  $("#btn-cal").addEventListener("click", async () => {
    if (!state.datesWithData.length) await discoverDates();
    else await discoverDates();
    openCalendar();
  });
  $("#cal-close").addEventListener("click", closeCalendar);
  $("#cal-modal").addEventListener("click", (e) => {
    if (e.target.id === "cal-modal") closeCalendar();
    const day = e.target.closest("[data-iso]");
    if (day && !day.disabled) {
      closeCalendar();
      loadDate(day.dataset.iso).catch((err) => alert(err.message));
    }
  });
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    window._deferredPrompt = e;
    maybeShowInstall();
  });
}

async function main() {
  bind();
  const params = new URLSearchParams(location.search);
  if (params.get("tab") && $$(".nav-item").some((b) => b.dataset.tab === params.get("tab"))) {
    state.tab = params.get("tab");
    $$(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.tab === state.tab));
  }
  const jour = params.get("jour");
  if (jour && /^\d{4}-\d{2}-\d{2}$/.test(jour)) {
    state.calSelected = jour;
    const [yy, mm] = jour.split("-").map(Number);
    state.calYear = yy;
    state.calMonth = mm;
  }
  await loadResults();
  await loadLive();
  await loadWeek();
  try {
    await loadDate(params.get("date"));
  } catch (err) {
    $("#date-label").textContent = "Données indisponibles";
    $("#main").innerHTML = alertHTML() + `<div class="empty"><strong>Chargement impossible</strong>${esc(err.message)}</div>`;
  }
  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("sw.js");
      navigator.serviceWorker.addEventListener("message", (ev) => {
        if (ev.data && ev.data.type === "OPEN_TAB" && ev.data.tab) {
          state.tab = ev.data.tab;
          $$(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.tab === state.tab));
          render();
        }
      });
    } catch (_) { /* hors ligne plus tard */ }
  }
}

setInterval(() => {
  if (document.visibilityState !== "visible") return;
  loadLive().then(() => {
    updateLiveChip();
    if (state.tab === "live") render();
  });
}, 60000);

main();
