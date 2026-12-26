// "Compare extensions": up to five lines in one chart.
import { drawChart } from "./chart.js";
import { byName, extensions, pointsOf, ranked, weeksInRange } from "./data.js";
import { $, copyText, dot, drawOptions, el } from "./dom.js";
import { SCALES, comparisonQuery, linkTo, requested, updateUrl, view } from "./view.js";

const COLOURS = [1, 2, 3, 4, 5];
const colourVariable = (colour) => `var(--s${colour})`;

/** Start with the extensions in the address, or else the four most downloaded. */
export function chooseComparison() {
  const pick = (names) => names.map((name, i) => ({ name, colour: COLOURS[i] }));
  if (requested.compared.length) {
    const known = [...new Set(requested.compared)].filter((name) => byName.has(name));
    view.compared = pick(known.slice(0, 5));
  }
  if (!view.compared.length) view.compared = pick(extensions.slice(0, 4).map(({ name }) => name));
  $("names").replaceChildren(...ranked.map(({ name }) => el("option", { value: name })));
}

export function drawComparison() {
  drawOptions("scale", Object.entries(SCALES), view.scale, (scale) => {
    view.scale = scale;
    drawComparison();
    keepComparison();
  });
  $("chips").replaceChildren(...view.compared.map(chip));

  const weeks = weeksInRange();
  const lines = view.compared.map(({ name, colour }) => ({
    name,
    colour: colourVariable(colour),
    points: pointsOf(name, weeks),
  }));
  drawChart($("cmp"), lines, {
    label: "Weekly downloads of the selected extensions",
    height: 300,
    log: view.scale === "log",
    nameLines: innerWidth > 640,
  });
}

function chip(item) {
  const remove = () => {
    view.compared = view.compared.filter((other) => other !== item);
    drawComparison();
    keepComparison();
  };
  return el(
    "button",
    { type: "button", className: "chip", title: `Remove ${item.name}`, onclick: remove },
    dot(colourVariable(item.colour)),
    `${item.name} ×`,
  );
}

/** Add an extension, in place of the last one if there are already five. */
export function addToComparison(name) {
  if (!byName.has(name)) return;
  if (!view.compared.some((item) => item.name === name)) {
    if (view.compared.length >= 5) view.compared.pop();
    const used = view.compared.map((item) => item.colour);
    view.compared.push({ name, colour: COLOURS.find((colour) => !used.includes(colour)) });
    drawComparison();
  }
  keepComparison();
}

/** Put the comparison in the address. From now on it replaces the one the visitor came with. */
export function keepComparison() {
  updateUrl("comparison");
  requested.compared = [];
}

$("add").onchange = ({ target }) => {
  addToComparison(target.value.trim());
  target.value = "";
};

$("copy").onclick = (event) => copyText(event.currentTarget, linkTo(comparisonQuery()));
