// The highlight cards, and the table of extensions with its tabs.
import { sparkline } from "./chart.js";
import { colourOf, isCore, kindOf, latest, ranked, rankings, realUse, recentPoints, totals } from "./data.js";
import { openDetail } from "./detail.js";
import { $, changeLabel, el } from "./dom.js";
import { formatDay, formatNumber, formatShare, formatShort } from "./format.js";
import { PERIODS, TABS, lastPeriod, updateUrl, view } from "./view.js";

const REAL_USE = { strong: ["Strong", "s2"], some: ["Some", "s1"], none: ["None yet", ""] };

export function drawCards() {
  const top = ranked[0];
  const lists = rankings();
  const newcomer = lists.new[0];
  const rising = lists.up.find((extension) => extension !== newcomer);
  const before = view.period === "7" ? " vs a typical week" : ` vs the ${PERIODS[view.period]} before`;

  $("cards").replaceChildren(
    card("--s1", `Downloads, ${lastPeriod()}`, formatShort(totals.downloads), [
      changeLabel(totals.change),
      before,
    ]),
    extensionCard("--s4", "Most downloaded", top, [
      `${formatShort(top.downloads)} · ${formatShare(top.share)} of all`,
    ]),
  );
  if (rising) {
    const details = [changeLabel(rising.change), ` to ${formatShort(rising.weekly)} a week`];
    $("cards").append(extensionCard("--s6", "Rising fast", rising, details));
  }
  if (newcomer) {
    const details = [`${formatShort(newcomer.weekly)} a week · first seen ${formatDay(newcomer.firstSeen)}`];
    $("cards").append(extensionCard("--s7", "Top newcomer", newcomer, details));
  }
}

function card(colour, title, headline, details, onclick) {
  const node = el(
    onclick ? "button" : "div",
    { className: "hi", ...(onclick && { type: "button", onclick }) },
    el("span", { className: "k" }, title),
    el("b", {}, headline),
    el("span", { className: "d" }, ...details),
  );
  node.style.setProperty("--c", `var(${colour})`);
  return node;
}

const extensionCard = (colour, title, extension, details) =>
  card(colour, title, extension.name, details, () => openDetail(extension.name));

export function drawBoard() {
  const lists = rankings();
  const list = lists[view.tab];
  drawTabs(lists);
  $("boardsub").textContent = explanation();
  $("rows").replaceChildren(
    list.length ? table(list) : el("p", { className: "sub" }, `Nothing to show for the ${lastPeriod()}.`),
  );

  const more = $("more");
  const shown = view.rows;
  const next = shown <= 10 ? Math.min(35, list.length) : list.length;
  more.hidden = shown >= list.length;
  more.textContent = next < list.length ? `Show ${next - shown} more` : `Show all ${list.length}`;
  more.onclick = () => {
    view.rows = next;
    drawBoard();
    $("rows").querySelectorAll(".name")[shown]?.focus();
  };
}

function drawTabs(lists) {
  const tabs = Object.entries(TABS).map(([key, { label, colour }]) => {
    const isCurrent = key === view.tab;
    const tab = el(
      "button",
      {
        type: "button",
        role: "tab",
        id: `t-${key}`,
        "aria-selected": isCurrent,
        "aria-controls": "board",
        tabIndex: isCurrent ? 0 : -1,
        onclick: () => openTab(key),
      },
      key === "top" ? label : `${label} ${lists[key].length}`,
    );
    tab.style.setProperty("--c", `var(${colour})`);
    return tab;
  });
  $("tabs").replaceChildren(...tabs);
  $("board").setAttribute("aria-labelledby", `t-${view.tab}`);
}

function openTab(key) {
  view.tab = key;
  view.rows = 10;
  drawBoard();
  $(`t-${key}`).focus();
  updateUrl("ranking");
}

$("tabs").onkeydown = (event) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!step) return;
  const keys = Object.keys(TABS);
  openTab(keys[(keys.indexOf(view.tab) + step + keys.length) % keys.length]);
};

function explanation() {
  const before = view.period === "7" ? "the last few normal weeks" : `the ${PERIODS[view.period]} before`;
  const busyCore = isCore && "with at least 1,000 downloads a week"; // the limits set by isBusy in data.js
  switch (view.tab) {
    case "top":
      return `Downloads in the ${lastPeriod()}. Click any row for details.`;
    case "new":
      if (isCore) return `First seen in the ${lastPeriod()}.`;
      return `First seen in the ${lastPeriod()}. The median extension gets ${formatNumber(totals.background)} downloads a week, probably from automated traffic, so “Real use” shows who stands out: some from 2 times that level, strong from 5.`;
    case "up":
      return `A typical week is up at least 10% on ${before}, among extensions ${busyCore || "with well above the usual background downloads"}.`;
    case "down":
      return `A typical week is down at least 10% on ${before}, among extensions ${busyCore || "that normally get well above the usual background downloads"}.`;
  }
}

/** The columns of the open tab. cell(extension, i) returns what goes in a row. */
function columns(list) {
  const { tab } = view;
  const colour = (extension) =>
    tab === "top" ? colourOf(extension.name) || "var(--soft)" : `var(${TABS[tab].colour})`;

  const barsOf = (key) => {
    const largest = Math.max(...list.map((e) => e[key]), 1);
    return (e) => bar(e[key], largest, colour(e));
  };
  const rank = { title: "#", className: "c-rank", cell: (e, i) => i + 1 };
  const extension = { title: "Extension", className: "", cell: nameAndDescription };
  const trend = {
    title: "3 months",
    className: "c-spark",
    cell: (e) => sparkline(recentPoints(e.name), colour(e), latest.time),
  };
  const change = { title: "Change", className: "r c-chg", cell: (e) => changeLabel(e.change) };

  if (tab === "top") {
    const total = { title: `Last ${PERIODS[view.period]}`, className: "c-bar", cell: barsOf("downloads") };
    const share = { title: "Share", className: "r c-num c-share", cell: (e) => formatShare(e.share) };
    return [rank, extension, total, share, trend, change];
  }
  if (tab === "new") {
    const weekly = { title: "Typical week", className: "c-bar", cell: barsOf("weekly") };
    const seen = { title: "First seen", className: "c-num c-first", cell: (e) => formatDay(e.firstSeen) };
    const use = { title: "Real use", className: "c-sig", cell: realUsePill };
    return [rank, extension, weekly, seen, ...(isCore ? [] : [use]), trend];
  }
  // No bars: one giant would flatten them, and the change is what matters.
  const weekly = { title: "Per week", className: "r c-num", cell: (e) => formatShort(e.weekly) };
  const before = { title: "Before", className: "r c-num c-share", cell: (e) => formatShort(e.weeklyBefore) };
  return [rank, extension, weekly, before, trend, change];
}

function table(list) {
  const cols = columns(list);
  const heads = cols.map(({ title, className }) => el("th", { className, scope: "col" }, title));
  const rows = list.slice(0, view.rows).map((extension, i) => {
    const cells = cols.map(({ className, cell }) => el("td", { className }, cell(extension, i)));
    return el("tr", { onclick: () => openDetail(extension.name) }, ...cells);
  });
  return el("table", {}, el("thead", {}, el("tr", {}, ...heads)), el("tbody", {}, ...rows));
}

function nameAndDescription(extension) {
  const { name, description } = extension;
  const text = [kindOf(extension), description].filter(Boolean).join(" · ");
  const cell = document.createDocumentFragment();
  cell.append(
    el("button", { type: "button", className: "name clip" }, name),
    el("div", { className: "sub clip", title: description || "" }, text),
  );
  return cell;
}

function bar(value, largest, colour) {
  const filled = el("i");
  filled.style.width = `${(100 * value) / largest}%`;
  const node = el("div", { className: "bar" }, filled, el("span", {}, formatShort(value)));
  node.style.setProperty("--c", colour);
  return node;
}

function realUsePill(extension) {
  const [label, className] = REAL_USE[realUse(extension)];
  return el("span", { className: `pill ${className}` }, label);
}
