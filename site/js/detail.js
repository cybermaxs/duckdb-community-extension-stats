// The side panel about one extension.
import { drawChart, hideTip } from "./chart.js";
import { addToComparison } from "./compare.js";
import { byName, colourOf, isCore, kindOf, pointsOf, realUse, weeks } from "./data.js";
import { $, changeLabel, copyText, el } from "./dom.js";
import { formatDate, formatNumber, formatShare } from "./format.js";
import { PERIODS, lastPeriod, linkTo, setUrl, updateUrl, view } from "./view.js";

const panel = $("detail");
let drawHistory; // draws the chart of the open panel

export function openDetail(name) {
  const extension = byName.get(name);
  if (!extension) return;
  const chart = el("figure");
  panel.replaceChildren(
    el(
      "div",
      { className: "in" },
      el(
        "div",
        { className: "row between", style: "flex-wrap:nowrap;align-items:start" },
        el("h2", { id: "dname" }, name),
        button("Close", () => panel.close()),
      ),
      extension.description && el("p", { style: "margin-top:8px" }, extension.description),
      el("p", { className: "sub", style: "margin-top:6px" }, origin(extension)),
      figures(extension),
      verdict(extension),
      el("h3", { style: "font-size:15px;margin-top:24px" }, "Downloads per week"),
      chart,
      ...howToInstall(extension),
      actions(extension),
    ),
  );
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;

  const line = { name, colour: colourOf(name) || "var(--s1)", points: pointsOf(name, weeks) };
  drawHistory = () =>
    drawChart(chart, [line], {
      label: `${name} weekly downloads`,
      height: 200,
      fill: true,
      circleDistorted: true,
    });
  drawHistory(); // Only now, because it takes the width of the open panel.
  setUrl(`ext=${name}`);
}

/** Fit the chart to the panel again, after the window changed size. */
export function redrawDetail() {
  if (panel.open) drawHistory();
}

panel.onclose = () => {
  hideTip();
  updateUrl();
};

// Selecting text can end outside the panel, so look at where the click started too.
let startedOutside = false;
panel.onpointerdown = (event) => (startedOutside = event.target === panel);
panel.onclick = (event) => {
  if (event.target === panel && startedOutside) panel.close();
};

const button = (label, onclick, className = "btn") =>
  el("button", { type: "button", className, onclick }, label);

const link = (label, href) => el("a", { className: "btn", href, target: "_blank", rel: "noopener" }, label);

/** "Written in C++ · first seen 6 Oct 2024" */
function origin(extension) {
  const { language, firstSeen, isFirstSeenExact } = extension;
  const orEarlier = isFirstSeenExact ? "" : " or earlier";
  const seen = `first seen ${formatDate(firstSeen)}${orEarlier}`;
  const kind = kindOf(extension);
  return [kind && `${kind} extension`, language && `Written in ${language}`, seen].filter(Boolean).join(" · ");
}

function figures(extension) {
  const typicalWeek = view.period === "7" ? extension.weeklyBefore : extension.weekly;
  const entries = [
    [`Last ${PERIODS[view.period]}`, formatNumber(extension.downloads)],
    ["Rank", extension.downloads > 0 ? `#${extension.rank}` : "–"],
    ["Share", formatShare(extension.share)],
    ["Typical week", formatNumber(typicalWeek)],
    ["Change", changeLabel(extension.change)],
    ["Best normal week", formatNumber(extension.bestNormalWeek)],
  ];
  return el(
    "div",
    { className: "stats" },
    ...entries.map(([label, value]) =>
      el("div", {}, el("span", { className: "sub" }, label), el("b", {}, value)),
    ),
  );
}

/** One sentence on whether people really use it. */
function verdict(extension) {
  // Core extensions are far above automated traffic, so there is nothing to tell apart.
  if (isCore && extension.downloads >= 5) return null;
  const [text, colour] = describeUse(extension);
  const node = el("p", { className: "say" }, text);
  node.style.setProperty("--c", `var(${colour})`);
  return node;
}

function describeUse(extension) {
  const times = extension.timesBackground;
  if (extension.downloads < 5) return [`Almost no downloads in the ${lastPeriod()}.`, "--s2"];
  switch (realUse(extension)) {
    case "strong":
      return [
        `Strong sign of real use: ${formatNumber(times)} times what the median extension gets.`,
        "--s6",
      ];
    case "some":
      return [`Some sign of real use: ${times.toFixed(1)} times what the median extension gets.`, "--s4"];
    default:
      return [
        "No clear sign of real use: close to what almost every extension gets, probably from automated traffic.",
        "--soft",
      ];
  }
}

function howToInstall({ name, isListed, isCore }) {
  if (!isListed) {
    const text = isCore
      ? "Not in the list of extensions that comes with DuckDB. It may be old, new or experimental."
      : "Not in DuckDB’s community repository today. It may have been removed, renamed or moved.";
    return [el("p", { className: "sub", style: "margin-top:24px" }, text)];
  }
  const sql = `INSTALL ${name}${isCore ? "" : " FROM community"};\nLOAD ${name};`;
  return [
    el(
      "div",
      { className: "row between", style: "margin:24px 0 8px" },
      el("h3", { style: "font-size:15px" }, "Try it in DuckDB"),
      button("Copy", (event) => copyText(event.currentTarget, sql)),
    ),
    el("pre", {}, sql),
  ];
}

function actions({ name, isListed, isCore, repo }) {
  const compare = () => {
    panel.close();
    addToComparison(name);
    $("compare").scrollIntoView({ block: "center" });
  };
  // The pages of core extensions follow no single naming rule, so link to the list of them.
  const documentation = isCore
    ? "https://duckdb.org/docs/current/core_extensions/overview"
    : `https://duckdb.org/community_extensions/extensions/${name}.html`;
  return el(
    "div",
    { className: "row", style: "margin-top:22px" },
    button("Add to comparison", compare, "btn main"),
    isListed && link("Documentation", documentation),
    repo && link("GitHub", `https://github.com/${repo}`),
    button("Copy link", (event) => copyText(event.currentTarget, linkTo(`ext=${name}`))),
  );
}
