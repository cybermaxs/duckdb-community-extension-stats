// "Trends": total downloads, and the share of the top extensions.
import { drawChart } from "./chart.js";
import { drawComparison, keepComparison } from "./compare.js";
import {
  colourOf,
  massDownloads,
  ranked,
  releaseBetween,
  releases,
  topNames,
  weeks as allWeeks,
  weeksInRange,
} from "./data.js";
import { openDetail } from "./detail.js";
import { $, dot, drawOptions, el } from "./dom.js";
import { DAY, formatDay, formatMonth, formatShare } from "./format.js";
import { RANGES, lastPeriod, view } from "./view.js";

export function drawTrends() {
  const ranges = Object.entries(RANGES).map(([key, { label }]) => [
    key,
    key === "all" ? `${label} ${formatMonth(allWeeks[0].time)}` : label,
  ]);
  drawOptions("range", ranges, view.range, (range) => {
    view.range = range;
    drawTrends();
    keepComparison();
  });
  const weeks = weeksInRange();
  drawTotal(weeks);
  drawShares(weeks);
  drawComparison();
}

const listDays = (times, separator) => times.map(formatDay).join(separator);

function drawTotal(weeks) {
  const points = weeks.map(({ time, total, distortion }) => ({ time, value: total, distortion }));
  drawChart($("total"), [{ name: "downloads", colour: "var(--s1)", points }], {
    label: "Total weekly downloads, with DuckDB releases",
    fill: true,
    circleDistorted: true,
    releases,
  });

  const unusual = massDownloads(weeks).map(({ times, release }) => {
    const reason = release ? `, probably because of DuckDB ${release}` : "";
    return `Nearly every extension was mass-downloaded in the weeks to ${listDays(times, " and ")}${reason}.`;
  });
  const low = weeks.filter((week) => week.distortion === "low").map((week) => week.time);
  if (low.length) unusual.push(`Unusually low, perhaps incomplete: ${listDays(low, ", ")}.`);
  if (unusual.length) unusual.unshift("Hollow dots are unusual weeks.");
  $("flags").textContent = ["Vertical lines are DuckDB releases.", ...unusual].join(" ");
}

function drawShares(weeks) {
  const bands = topNames().map((name) => ({ name, colour: colourOf(name), points: [] }));
  const others = { name: "All others", colour: "var(--other)", points: [] };

  // When everything is mass-downloaded, every share collapses although nobody lost downloads.
  for (const { time, total, distortion, downloads } of weeks) {
    if (distortion === "bulk") continue;
    let low = 0;
    for (const band of bands) {
      const value = (downloads.get(band.name) || 0) / total;
      band.points.push({ time, value, low, high: low + value, distortion });
      low += value;
    }
    others.points.push({ time, value: 1 - low, low, high: 1, distortion });
  }
  drawChart($("share"), [...bands, others], {
    label: "Share of weekly downloads: this week’s top 6 and all others",
    stacked: true,
    gapLabel: (from, to) => {
      const release = releaseBetween(from, to - 7 * DAY);
      return release ? `DuckDB ${release} release, not shown` : "Mass downloads, not shown";
    },
  });

  const sumOfShares = (list) => list.reduce((sum, extension) => sum + extension.share, 0);
  const top10 = formatShare(sumOfShares(ranked.slice(0, 10)));
  $("sharesub").textContent = `The top 10 account for ${top10} of the ${lastPeriod()}`;

  const key = (name, colour, share) => [
    dot(colour),
    el("span", { className: "clip" }, name),
    el("b", {}, formatShare(share)),
  ];
  const top = ranked.filter(({ name }) => colourOf(name)); // The most downloaded first, unlike the bands.
  $("sharekey").replaceChildren(
    ...top.map(({ name, share }) =>
      el("button", { type: "button", onclick: () => openDetail(name) }, ...key(name, colourOf(name), share)),
    ),
    el("div", {}, ...key(others.name, others.colour, 1 - sumOfShares(top))),
  );

  $("sharenote").textContent = massDownloads(weeks)
    .map(({ times, release }) => {
      const reason = release ? `, probably because of the DuckDB ${release} release` : "";
      return `No data is missing: the weeks to ${listDays(times, " and ")} are hidden because nearly every extension was mass-downloaded${reason}. That distorts the shares.`;
    })
    .join(" ");
}
