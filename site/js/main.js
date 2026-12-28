// Starts the page: load the numbers, draw every section, and refresh once an hour.
import { chooseComparison } from "./compare.js";
import { applyPeriod, byName, latest, loadData, totals, weeks } from "./data.js";
import { openDetail, redrawDetail } from "./detail.js";
import { $, drawOptions } from "./dom.js";
import { DAY, HOUR, formatDate, formatDay } from "./format.js";
import { drawBoard, drawCards } from "./rankings.js";
import "./search.js";
import { drawTrends } from "./trends.js";
import { PERIODS, requested, updateUrl, view } from "./view.js";

async function refresh() {
  let failed = false;
  try {
    await loadData();
  } catch (error) {
    failed = true;
    console.error(error);
  }
  if (weeks.length) draw();
  if (failed) {
    $("status").textContent = weeks.length
      ? "Could not check for newer numbers"
      : "Could not load the numbers. Please try again later.";
  }
}

function draw() {
  $("main").hidden = false;
  drawStatus();
  drawPeriod();
  drawCards();
  chooseComparison();
  drawBoard();
  drawTrends();
}

function drawStatus() {
  const age = Math.floor((Date.now() - latest.time) / DAY);
  $("status").textContent =
    age > 2
      ? `Last updated ${formatDate(latest.time)}: newer numbers are not available yet`
      : `Updated daily, last on ${formatDate(latest.time)}`;
}

/** The current week always counts in the 7-day figures, so say when they are not to be trusted. */
const UNUSUAL_WEEK = {
  bulk: ". Nearly every extension jumped this week, so an increase says little.",
  low: ". Unusually low for nearly every extension, perhaps incomplete, so a decrease says little.",
};

function drawPeriod() {
  const options = Object.entries(PERIODS).map(([key, label]) => [key, `Last ${label}`]);
  drawOptions("period", options, view.period, (period) => {
    view.period = period;
    view.rows = 10;
    applyPeriod();
    draw();
    updateUrl();
  });

  const { from, to, distortedWeeks } = totals;
  const fullWeeks = { 30: " (4 full weeks)", 90: " (13 full weeks)" }[view.period] || "";
  const unusual = distortedWeeks
    ? `. Includes ${distortedWeeks} unusual week${distortedWeeks > 1 ? "s" : ""}, left out of the comparisons.`
    : (view.period === "7" && UNUSUAL_WEEK[latest.distortion]) || "";
  $("span").textContent = `${formatDay(from)} to ${formatDate(to)}${fullWeeks}${unusual}`;
}

/** Go straight to what a shared link is about. */
function openRequested() {
  if (byName.has(requested.extension)) openDetail(requested.extension);
  else if (requested.compared.length) $("compare").scrollIntoView({ block: "center" });
}

let width = innerWidth;
let timer;
addEventListener("resize", () => {
  if (innerWidth === width) return; // Phones resize the page when the address bar hides.
  width = innerWidth;
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (!weeks.length) return;
    drawTrends();
    redrawDetail();
  }, 120);
});

await refresh();
if (weeks.length) openRequested();
setInterval(() => {
  if (!$("detail").open) refresh();
}, HOUR);
