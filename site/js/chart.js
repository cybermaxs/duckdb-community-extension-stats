// Charts as plain SVG, with a tooltip: lines, stacked areas and small trend lines.
// A line is { name, colour, points: [{ time, value, distortion }] }.
import { $, dot, el, svg } from "./dom.js";
import { DAY, formatDate, formatDay, formatNumber, formatShare, formatShort } from "./format.js";

const DISTORTIONS = {
  bulk: "Nearly every extension jumped this week",
  low: "Unusually low for nearly every extension",
};

/**
 * Draw a chart in a box. Options:
 * - label: what screen readers say
 * - height: in pixels
 * - log: use a logarithmic scale
 * - stacked: values are shares of 100%, and points also hold { low, high }
 * - fill: shade the area below the line
 * - circleDistorted: circle the distorted weeks
 * - nameLines: write the names at the end of the lines, if there is room
 * - releases: [{ version, time }], as vertical lines
 * - gapLabel: (from, to) => text to write over missing weeks
 */
export function drawChart(box, lines, options = {}) {
  const points = lines.flatMap((line) => line.points);
  if (!points.length) {
    box.replaceChildren(el("p", { className: "sub" }, "No data in this period."));
    return;
  }
  const times = [...new Set(points.map((point) => point.time))].sort((a, b) => a - b);
  const plot = layOut(box, lines, points, times, options);

  drawValueAxis(plot, options);
  drawMonths(plot);
  lines.forEach((line, i) => {
    const runs = splitAtGaps(line.points);
    if (options.gapLabel && i === 0) drawGaps(plot, runs, options.gapLabel);
    if (options.stacked) runs.forEach((run) => drawBand(plot, run, line.colour));
    else drawLine(plot, line, runs, options);
  });
  if (options.releases) drawReleases(plot, options.releases);
  addTooltip(plot, lines, times, options);
  box.replaceChildren(plot.root);
}

/** Work out the drawing area, and where each time (x) and value (y) goes in it. */
function layOut(box, lines, points, times, options) {
  const { label = "", height = 230 } = options;
  const width = box.clientWidth || 300;
  const top = options.releases ? 26 : 12;
  const bottom = height - 22;
  const { ticks, fraction } = valueScale(points, options);
  const y = (value) => top + (bottom - top) * (1 - fraction(value));

  const nameLines = options.nameLines && namesFit(lines, y);
  const left = options.stacked ? 38 : 44;
  const right = width - (nameLines ? 120 : 14);
  const start = times[0];
  const end = Math.max(times.at(-1), start + DAY);
  const x = (time) => left + ((right - left) * (time - start)) / (end - start);

  const root = svg("svg", {
    viewBox: `0 0 ${width} ${height}`,
    width,
    height,
    role: "img",
    "aria-label": label,
  });
  return { root, width, height, left, right, top, bottom, start, end, ticks, x, y, nameLines };
}

/** Whether the names at the end of the lines would not overlap. */
function namesFit(lines, y) {
  const ends = lines
    .filter((line) => line.points.length)
    .map((line) => y(line.points.at(-1).value))
    .sort((a, b) => a - b);
  return ends.every((end, i) => i === 0 || end - ends[i - 1] >= 13);
}

/** The values to mark on the axis, and how far up a value goes, from 0 to 1. */
function valueScale(points, { stacked, log }) {
  if (stacked) return { ticks: [0, 0.25, 0.5, 0.75, 1], fraction: (value) => value };

  const values = points.map((point) => point.value);
  const largest = Math.max(...values, 1);
  if (log) {
    const from = Math.floor(Math.log10(Math.max(1, Math.min(...values))));
    const to = Math.max(from + 1, Math.ceil(Math.log10(largest)));
    const ticks = Array.from({ length: to - from + 1 }, (_, i) => 10 ** (from + i));
    return { ticks, fraction: (value) => (Math.log10(Math.max(value, 10 ** from)) - from) / (to - from) };
  }
  const ticks = roundTicks(largest);
  return { ticks, fraction: (value) => value / ticks.at(-1) };
}

/** Up to five round values, from 0 to just past the largest. */
function roundTicks(largest) {
  const power = 10 ** Math.floor(Math.log10(largest));
  const step = [0.25, 0.5, 1, 2, 2.5, 5]
    .map((size) => size * power)
    .find((size) => size * 4 >= largest && Number.isInteger(size));
  const ticks = [0, 1, 2, 3, 4].map((i) => i * step);
  return ticks.filter((_, i) => i === 0 || ticks[i - 1] < largest);
}

function drawValueAxis({ root, left, right, ticks, y }, { stacked }) {
  for (const value of ticks) {
    const text = stacked ? `${value * 100}%` : formatShort(value);
    root.append(
      svg("line", { class: "g", x1: left, x2: right, y1: y(value), y2: y(value) }),
      svg("text", { x: left - 8, y: y(value) + 4, "text-anchor": "end" }, text),
    );
  }
}

function drawMonths({ root, height, left, right, start, end, x }) {
  const months = [];
  const first = new Date(start);
  for (let i = 1; ; i++) {
    const month = Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + i, 1);
    if (month > end) break;
    months.push(month);
  }
  const year = months.length > 14 ? { year: "2-digit" } : {};
  const format = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC", ...year });
  const every = Math.ceil(months.length / ((right - left) / 58)); // each label needs 58 pixels
  for (const month of months.filter((_, i) => i % every === 0)) {
    root.append(svg("text", { x: x(month), y: height - 4, "text-anchor": "middle" }, format.format(month)));
  }
}

/** Split points where weeks are missing, so lines stop there. */
function splitAtGaps(points) {
  const runs = [];
  points.forEach((point, i) => {
    if (i === 0 || point.time - points[i - 1].time > 10 * DAY) runs.push([]);
    runs.at(-1).push(point);
  });
  return runs;
}

function drawGaps({ root, top, bottom, x }, runs, gapLabel) {
  runs.slice(1).forEach((run, i) => {
    const from = runs[i].at(-1).time;
    const to = run[0].time;
    const width = x(to) - x(from);
    root.append(svg("rect", { x: x(from), y: top, width, height: bottom - top, fill: "var(--page)" }));
    if (width < 14) return;
    const middle = { x: (x(from) + x(to)) / 2, y: (top + bottom) / 2 };
    const attributes = {
      ...middle,
      "text-anchor": "middle",
      "dominant-baseline": "central",
      transform: `rotate(-90 ${middle.x} ${middle.y})`,
    };
    root.append(svg("text", attributes, gapLabel(from, to)));
  });
}

/** The corners of a path through some points. key says which of their values to use. */
const corners = ({ x, y }, points, key = "value") =>
  points.map((point) => `${x(point.time).toFixed(1)} ${y(point[key]).toFixed(1)}`);

function drawBand(plot, run, colour) {
  const outline = [...corners(plot, run, "high"), ...corners(plot, run, "low").reverse()];
  plot.root.append(
    svg("path", {
      d: `M${outline.join("L")}Z`,
      fill: colour,
      stroke: "var(--surface)",
      "stroke-width": 1.5,
      "stroke-linejoin": "round",
    }),
  );
}

function drawLine(plot, { name, colour, points }, runs, { fill, circleDistorted }) {
  const { root, ticks, x, y } = plot;
  for (const run of runs) {
    const d = `M${corners(plot, run).join("L")}`;
    if (fill) {
      const floor = y(ticks[0]);
      const area = `${d}L${x(run.at(-1).time)} ${floor}L${x(run[0].time)} ${floor}Z`;
      root.append(svg("path", { d: area, fill: colour, opacity: 0.12 }));
    }
    root.append(
      svg("path", {
        d,
        fill: "none",
        stroke: colour,
        "stroke-width": 2,
        "stroke-linejoin": "round",
        "stroke-linecap": "round",
      }),
    );
  }
  if (!points.length) return;

  const circle = (point, inside, border) =>
    svg("circle", {
      cx: x(point.time),
      cy: y(point.value),
      r: 4.5,
      fill: inside,
      stroke: border,
      "stroke-width": 2,
    });
  if (circleDistorted) {
    const distorted = points.filter((point) => point.distortion);
    root.append(...distorted.map((point) => circle(point, "var(--surface)", colour)));
  }
  const last = points.at(-1);
  root.append(circle(last, colour, "var(--surface)"));
  if (plot.nameLines) {
    const text = name.length > 17 ? `${name.slice(0, 16)}…` : name;
    root.append(svg("text", { x: x(last.time) + 9, y: y(last.value) + 4 }, text));
  }
}

/** A vertical line per release, and its version where there is room. Major versions get theirs first. */
function drawReleases({ root, top, bottom, start, end, x }, releases) {
  const isMajor = (release) => release.version.endsWith(".0.0");
  const labelled = [];
  releases
    .filter(({ time }) => time >= start && time <= end)
    .sort((a, b) => isMajor(b) - isMajor(a) || b.time - a.time)
    .forEach(({ version, time }) => {
      const at = x(time);
      const line = { x1: at, x2: at, y1: top - 6, y2: bottom, stroke: "var(--soft)", "stroke-width": 1 };
      root.append(svg("line", line));
      if (labelled.some((other) => Math.abs(other - at) < 36)) return;
      labelled.push(at);
      root.append(svg("text", { x: at, y: top - 11, "text-anchor": "middle" }, version));
    });
}

/** Show the figures of the week under the pointer or finger, or of the week picked with the arrow keys. */
function addTooltip({ root, width, height, top, bottom, x }, lines, times, { stacked, releases = [] }) {
  const cursor = svg("line", {
    y1: top,
    y2: bottom,
    stroke: "var(--ink)",
    "stroke-width": 1,
    visibility: "hidden",
  });
  const surface = svg("rect", { x: 0, y: 0, width, height, fill: "transparent", tabindex: 0 });
  root.append(cursor, surface);
  let picked = times.length - 1;

  function show(position) {
    const time = times[picked];
    cursor.setAttribute("x1", x(time));
    cursor.setAttribute("x2", x(time));
    cursor.setAttribute("visibility", "visible");

    const found = lines
      .map((line) => ({ line, point: line.points.find((point) => point.time === time) }))
      .filter(({ point }) => point);
    if (!stacked) found.sort((a, b) => b.point.value - a.point.value);
    const rows = found.map(({ line, point }) => ({
      colour: line.colour,
      value: stacked ? formatShare(point.value) : formatNumber(point.value),
      text: line.name,
    }));
    const distortion = found[0]?.point.distortion;
    if (distortion) rows.push({ text: DISTORTIONS[distortion] });
    for (const release of releases) {
      if (release.time > time || release.time <= time - 7 * DAY) continue;
      rows.push({ text: `DuckDB ${release.version} released ${formatDay(release.time)}` });
    }
    showTip(position, `7 days to ${formatDate(time)}`, rows);
  }

  function showAtPicked() {
    const box = root.getBoundingClientRect();
    show({ clientX: box.left + x(times[picked]), clientY: box.top + top });
  }

  function hide() {
    cursor.setAttribute("visibility", "hidden");
    hideTip();
  }

  function pick(event) {
    const at = event.clientX - root.getBoundingClientRect().left;
    const distance = (i) => Math.abs(x(times[i]) - at);
    picked = times.reduce((best, _, i) => (distance(i) < distance(best) ? i : best), 0);
    // Next to a finger, a hand would cover the figures.
    if (event.pointerType === "touch") showAtPicked();
    else show(event);
  }

  surface.onpointermove = pick;
  surface.onpointerup = pick; // A tap does not move.
  surface.onpointerleave = (event) => {
    if (event.pointerType !== "touch") return hide();
    // The finger was lifted. Keep the figures until the next touch or scroll.
    for (const type of ["pointerdown", "scroll", "resize"]) {
      addEventListener(type, hide, { capture: true, once: true });
    }
  };
  surface.onblur = hide;
  surface.onfocus = () => {
    if (surface.matches(":focus-visible")) showAtPicked();
  };
  surface.onkeydown = (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    picked = Math.max(0, Math.min(times.length - 1, picked + step));
    showAtPicked();
  };
}

/** rows: [{ colour, value, text }], where colour and value are optional. */
function showTip({ clientX, clientY }, title, rows) {
  const tip = $("tip");
  tip.replaceChildren(
    el("b", {}, title),
    ...rows.map(({ colour, value, text }) =>
      el("div", {}, colour && dot(colour), value && el("b", {}, value), text),
    ),
  );
  // A popover, so it also shows above the open detail panel.
  if (tip.showPopover) {
    if (tip.matches(":popover-open")) tip.hidePopover();
    tip.showPopover();
  }
  tip.style.display = "block";

  const { width, height } = tip.getBoundingClientRect();
  const fitsRight = clientX + 14 + width <= innerWidth - 8;
  const left = fitsRight ? clientX + 14 : Math.max(8, clientX - width - 14);
  const top = Math.max(8, Math.min(clientY + 14, innerHeight - height - 8));
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

export function hideTip() {
  const tip = $("tip");
  tip.style.display = "none";
  if (tip.hidePopover && tip.matches(":popover-open")) tip.hidePopover();
}

/** A small trend line for a table row, over the 91 days before end. */
export function sparkline(points, colour, end) {
  const width = 108;
  const height = 26;
  const root = svg("svg", { viewBox: `0 0 ${width} ${height}`, width, height, "aria-hidden": "true" });
  if (!points.length) return root;

  const largest = Math.max(...points.map((point) => point.value), 1);
  const x = (time) => 3 + ((width - 8) * (time - (end - 91 * DAY))) / (91 * DAY);
  const y = (value) => height - 3 - ((height - 7) * value) / largest;
  const last = points.at(-1);
  root.append(
    svg("path", {
      d: `M${corners({ x, y }, points).join("L")}`,
      fill: "none",
      stroke: colour,
      "stroke-width": 1.75,
      "stroke-linejoin": "round",
    }),
    svg("circle", { cx: x(last.time), cy: y(last.value), r: 3, fill: colour }),
  );
  return root;
}
