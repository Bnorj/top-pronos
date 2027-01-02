/* Top Pronos — combos du jour (PWA). Données : data/latest.json, data/predictions-AAAA-MM-JJ.json, data/results.json */
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const state = { tab: "combos", data: null, date: null, results: null, dates: [] };
const STATUS_FR = { won: "Gagné", lost: "Perdu", pending: "En attente", unverified: "Non vérifié" };
const RG = {
  title: "Jeu responsable — 18 ans et plus",
  text: "Les paris combinés sont risqués et aucun gain n'est garanti. Ne misez que ce que vous pouvez vous permettre de perdre.",
  help: "Besoin d'aide ? Joueurs Info Service : 09 74 75 13 13 (appel non surtaxé).",
};

const fmtOdds = (n) => (n == null || n === "" || Number.isNaN(Number(n)) ? "n.d." : Number(n).toFixed(2).replace(".", ","));
const hasCombos = (d) => !!d && !!(d.combo_toptip || (d.combos || []).length || d.combo_grosse_cote);
const fmtDay = (iso) => {
  if (!iso) return "";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return d && m ? `${d}/${m}` : "";
};

async function getJson(url) {
  try {
    const r = await fetch(`${url}?t=${Date.now()}`, { cache: "no-store" });
    return r.ok ? await r.json() : null;
  } catch (e) { return null; }
}

function ticketsOf(d) {
  const out = [];
  if (d.combo_toptip && d.combo_toptip.legs) out.push({ ...d.combo_toptip, kind: "toptip" });
  (d.combos || []).forEach((c, i) => c.legs && out.push({ ...c, kind: "combo", id: c.id || `c${i + 1}`, title: c.title || `Combo ${i + 1}` }));
  if (d.combo_grosse_cote && d.combo_grosse_cote.legs) out.push({ ...d.combo_grosse_cote, kind: "grosse" });
  return out;
}

function resultFor(date, t) {
  const day = state.results && state.results.days && state.results.days[date];
  const list = (day && day.combos) || [];
  return list.find((x) => x.id === t.id) || list.find((x) => x.kind === t.kind && x.title === t.title) || null;
}

function legHtml(l, res) {
  const when = [l.league, l.country].filter(Boolean).join(" – ");
  const day = fmtDay(l.date);
  const time = l.time ? String(l.time).replace("h", ":") : "";
  const teams = l.match || `${l.home} – ${l.away}`;
  let status = "";
  if (res) {
    const score = res.scoreText ? `<span class="score">${esc(res.scoreText)}</span>` : "";
    status = `${score}<span class="tag ${esc(res.status)}">${STATUS_FR[res.status] || esc(res.status)}</span>`;
  }
  return `<div class="leg">
    <div class="when">${esc(when)} · ${esc(day)} ${esc(time)} (Paris)</div>
    <div><span class="teams">${esc(teams)}</span>
      <div class="pickrow"><span class="pickbadge">${esc(l.pick)}</span>${status}</div></div>
    <div class="odds">${fmtOdds(l.odds)}</div>
  </div>`;
}

function ticketHtml(t, date) {
  const res = resultFor(date, t);
  const kicker = t.kind === "toptip" ? "★ Le plus solide du jour" : t.kind === "grosse" ? "Risqué · petite mise" : t.type === "wins" ? "Victoires sèches (1 ou 2)" : "Combo de 2 matchs";
  const title = t.kind === "toptip" ? "Top Tip combo du jour" : t.kind === "grosse" ? (t.type === "wins" ? "Grosse cote victoires — RISQUÉ" : "Grosse cote combo — RISQUÉ") : t.title;
  const overall = res ? `<span class="tag ${esc(res.status)}">${STATUS_FR[res.status] || ""}</span>` : "";
  const legs = t.legs.map((l, i) => legHtml(l, res && res.legs && res.legs[i])).join("");
  const note = t.kind === "grosse" ? `<div class="stake-note">Ticket de ${t.legs.length} matchs : miser très peu (1 à 2 % de la bankroll).</div>` : "";
  return `<article class="ticket ${esc(t.kind)}">
    <div class="ticket-top">
      <div><p class="kicker">${esc(kicker)}</p><h3>${esc(title)}</h3>${overall}</div>
      <div class="total"><small>Cote totale</small>${fmtOdds(t.total)}</div>
    </div>${note}${legs}
  </article>`;
}

function rgHtml() {
  const rg = (state.data && state.data.responsibleGambling) || RG;
  return `<div class="rg"><strong>${esc(rg.title || RG.title)}</strong><br>${esc(rg.text || RG.text)}<br>${esc(rg.help || RG.help)}</div>`;
}

function chipsHtml() {
  if (state.dates.length < 2) return "";
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(new Date());
  return `<div class="day-chips">${state.dates.map((d) =>
    `<button class="day-chip${d === state.date ? " active" : ""}" data-date="${d}">${d === today ? "Aujourd'hui" : fmtDay(d)}</button>`).join("")}</div>`;
}

function renderCombos() {
  const d = state.data;
  $("#date-label").textContent = (d && hasCombos(d) && (d.dateLabel || d.date)) || "Combos du jour";
  if (!hasCombos(d)) {
    return `${chipsHtml()}<div class="empty"><strong>Pas encore de combos aujourd'hui</strong>Les combos du jour arrivent ici chaque matin.</div>${rgHtml()}`;
  }
  const ts = ticketsOf(d);
  const tip = ts.filter((t) => t.kind === "toptip");
  const combos = ts.filter((t) => t.kind === "combo");
  const gc = ts.filter((t) => t.kind === "grosse");
  let h = chipsHtml();
  h += tip.map((t) => ticketHtml(t, state.date)).join("");
  if (combos.length) h += `<div class="section-title">${combos.every((t) => t.type === "wins") ? "Victoires" : combos.some((t) => t.type === "wins") ? "Combos et victoires" : "Combos de 2 matchs"}</div>` + combos.map((t) => ticketHtml(t, state.date)).join("");
  if (gc.length) h += `<div class="section-title">Grosse cote</div>` + gc.map((t) => ticketHtml(t, state.date)).join("");
  return h + (d.verificationNote ? `<p class="muted" style="font-size:.72rem;margin:6px 2px">${esc(d.verificationNote)}</p>` : "") + rgHtml();
}

function statCard(label, c) {
  c = c || {};
  const settled = (c.won || 0) + (c.lost || 0);
  const rate = c.winRate != null ? `${String(c.winRate).replace(".", ",")} %` : "—";
  return `<div class="stat-card"><h3>${esc(label)}</h3><div class="big">${c.won || 0} / ${settled}</div>
    <p>${rate} gagnés${c.pending ? ` · ${c.pending} en attente` : ""}</p></div>`;
}

function renderResults() {
  $("#date-label").textContent = "Résultats des combos";
  const r = state.results;
  const cs = r && r.summary && r.summary.combos;
  const days = Object.values((r && r.days) || {}).filter((d) => d.combos && d.combos.length).sort((a, b) => b.date.localeCompare(a.date));
  if (!cs || !days.length) {
    return `<div class="empty"><strong>Pas encore de résultats</strong>Les combos notés apparaîtront ici après les matchs.</div>${rgHtml()}`;
  }
  let h = `<div class="section-title">Bilan depuis le premier combo</div><div class="stat-grid">
    ${statCard("Top Tip combo", cs.toptip)}${statCard("Combos de 2 matchs", cs.combo)}
    ${statCard("Grosse cote combo", cs.grosse)}${statCard("Jambes combos", cs.legs)}</div>
    <p class="muted" style="font-size:.72rem;margin:0 2px 8px">Un combo gagne seulement si les deux parties de chaque jambe gagnent. Scores : BBC Sport et ESPN.</p>`;
  h += `<div class="section-title">Historique</div>`;
  h += days.map((day) => `<section class="day-card"><h3>${esc(day.dateLabel || day.date)}</h3>${day.combos.map((t) => `
    <div class="res-row"><div class="l"><b>${esc(t.title)}</b>${t.legs.map((l) =>
      `<span>${esc(l.home)} – ${esc(l.away)} · ${esc(l.pick)}${l.scoreText ? ` (${esc(l.scoreText)})` : ""} · ${STATUS_FR[l.status] || ""}</span>`).join("")}</div>
      <div class="r"><span class="tag ${esc(t.status)}">${STATUS_FR[t.status] || ""}</span><span class="o">${fmtOdds(t.totalOdds)}</span></div></div>`).join("")}</section>`).join("");
  return h + rgHtml();
}

function render() {
  $("#main").innerHTML = state.tab === "results" ? renderResults() : renderCombos();
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.tab === state.tab));
}

async function loadDate(date) {
  const latest = state.latest;
  state.date = date;
  state.data = latest && latest.date === date ? latest : await getJson(`data/predictions-${date}.json`);
  render();
}

async function init() {
  if (new URLSearchParams(location.search).get("tab") === "results") state.tab = "results";
  const [latest, results] = await Promise.all([getJson("data/latest.json"), getJson("data/results.json")]);
  state.latest = latest;
  state.results = results;
  const set = new Set(Object.values((results && results.days) || {}).filter((d) => d.combos && d.combos.length).map((d) => d.date));
  if (hasCombos(latest)) set.add(latest.date);
  state.dates = [...set].sort().reverse();
  state.data = latest;
  state.date = latest && latest.date;
  if (!hasCombos(latest) && state.dates.length) {
    // Pas de combos aujourd'hui : on affiche le message vide, avec les jours précédents en raccourci.
    state.date = null;
  }
  render();
}

document.addEventListener("click", (e) => {
  const nav = e.target.closest(".nav-item");
  if (nav) { state.tab = nav.dataset.tab; render(); window.scrollTo(0, 0); return; }
  const chip = e.target.closest(".day-chip");
  if (chip) loadDate(chip.dataset.date);
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
init();
