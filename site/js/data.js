// The numbers, from data.json. They come from the tables built by sql/, through pipeline/build_site.py.
import { DAY } from "./format.js";
import { RANGES, view } from "./view.js";

/** For lines and bands, in an order where neighbours are easy to tell apart, also for colour-blind people. */
export const COLOURS = [1, 2, 3, 4, 5, 6].map((number) => `var(--s${number})`);

// Other files can read these, but only this file can change them.
export let isCore = false; // on the page about core extensions
export let isAll = false; // on the page about both community and core extensions
export let weeks = []; // { time, total, distortion: "bulk", "low" or null, downloads: Map of name to downloads }
export let latest; // the last week
export let releases = []; // { version, time }
export let extensions = []; // most downloaded first, over the last 7 days
export let ranked = []; // the same, over the chosen period
export let byName = new Map();
export let totals; // for the chosen period

let periods;
let colours = new Map(); // of the top extensions, in the order of COLOURS

const toTime = (date) => Date.parse(date + "T00:00:00Z");

export async function loadData() {
  const response = await fetch("data.json", { cache: "no-cache" });
  if (!response.ok) throw Error(response.status);
  const data = await response.json();
  isCore = data.source === "core";
  isAll = data.source === "all";

  weeks = data.weeks.map((week) => ({
    time: toTime(week.d),
    total: week.total,
    distortion: week.flag,
    downloads: new Map(),
  }));
  latest = weeks.at(-1);
  releases = data.releases.map(([version, date]) => ({ version, time: toTime(date) }));
  periods = data.periods;
  extensions = data.extensions.map((extension) => ({
    name: extension.name,
    isCore: isCore || extension.kind === "core",
    description: extension.desc,
    language: extension.lang,
    repo: extension.repo,
    isListed: extension.listed,
    firstSeen: toTime(extension.first),
    isFirstSeenExact: extension.firstExact,
    bestNormalWeek: extension.best,
    periods: extension.p,
  }));
  byName = new Map(extensions.map((extension) => [extension.name, extension]));

  // A series is [index of its first week, downloads, downloads, ...].
  for (const { name, series } of data.extensions) {
    const [start, ...values] = series;
    values.forEach((downloads, i) => {
      if (downloads != null) weeks[start + i].downloads.set(name, downloads);
    });
  }

  // build_site.py chooses who gets which, so that an extension keeps its colour from day to day.
  // Browsers can use the previous data.json for some minutes after an update. It may have no colours.
  const top = data.colours ?? extensions.slice(0, 6).map(({ name }) => name);
  colours = new Map(top.map((name, i) => [name, COLOURS[i]]));
  applyPeriod();
}

/** Put the figures of the chosen period on each extension. */
export function applyPeriod() {
  const { from, to, total, chg, bg, odd } = periods[view.period];
  totals = {
    from: toTime(from),
    to: toTime(to),
    downloads: total,
    change: chg,
    background: bg,
    distortedWeeks: odd,
  };
  for (const extension of extensions) {
    // The order set by build_site.py.
    [
      extension.downloads,
      extension.share,
      extension.rank,
      extension.weekly,
      extension.weeklyBefore,
      extension.change,
      extension.timesBackground,
      extension.timesBackgroundBefore,
      extension.isNew,
    ] = extension.periods[view.period] || [0, 0, null, 0, null, null, 0, null, false];
  }
  ranked = [...extensions].sort((a, b) => b.downloads - a.downloads);
}

/** Whether an extension has enough downloads for a change to mean something. */
function isBusy(extension) {
  // Most core extensions are really used, so the median one says nothing about automated traffic.
  if (isCore) return Math.max(extension.weekly, extension.weeklyBefore) >= 1000;
  return Math.max(extension.timesBackground, extension.timesBackgroundBefore) >= 3;
}

/** "Core" or "Community", on the page where that is not obvious. */
export const kindOf = (extension) => isAll && (extension.isCore ? "Core" : "Community");

/** The ranking behind each tab. */
export function rankings() {
  const busy = ranked.filter((e) => e.change != null && isBusy(e));
  return {
    top: ranked.filter((e) => e.downloads > 0),
    new: ranked.filter((e) => e.isNew && e.weekly >= 20).sort((a, b) => b.weekly - a.weekly),
    up: busy.filter((e) => e.change >= 0.1).sort((a, b) => b.change - a.change),
    down: busy.filter((e) => e.change <= -0.1).sort((a, b) => a.change - b.change),
  };
}

/** How clearly an extension stands out from automated traffic. */
export function realUse({ timesBackground }) {
  if (timesBackground >= 5) return "strong";
  return timesBackground >= 2 ? "some" : "none";
}

/** The colour of a top extension, or undefined. */
export const colourOf = (name) => colours.get(name);

/** The top extensions, in the order of COLOURS. */
export const topNames = () => [...colours.keys()];

export const weeksInRange = () =>
  weeks.filter((week) => week.time >= latest.time - RANGES[view.range].days * DAY);

/** The weekly downloads of one extension, as points for a chart. */
export const pointsOf = (name, inWeeks) =>
  inWeeks
    .filter((week) => week.downloads.has(name))
    .map((week) => ({ time: week.time, value: week.downloads.get(name), distortion: week.distortion }));

/** The last three months, for a small trend line. Mass downloads would flatten all the rest, so they are left out. */
export const recentPoints = (name) =>
  pointsOf(
    name,
    weeks.filter((week) => week.time >= latest.time - 91 * DAY && week.distortion !== "bulk"),
  );

/** A DuckDB release that may explain mass downloads, such as "2.0". */
export function releaseBetween(from, to) {
  const release = releases.findLast(({ time }) => time > from && time <= to);
  return release?.version.replace(/\.0$/, "");
}

/** Runs of weeks when nearly every extension was mass-downloaded, with the release that may explain each. */
export function massDownloads(inWeeks) {
  const runs = [];
  inWeeks.forEach((week, i) => {
    if (week.distortion !== "bulk") return;
    if (inWeeks[i - 1]?.distortion === "bulk") runs.at(-1).push(week.time);
    else runs.push([week.time]);
  });
  // The release came between the last normal week and the end of the spike.
  return runs.map((times) => ({ times, release: releaseBetween(times[0] - 7 * DAY, times.at(-1)) }));
}
