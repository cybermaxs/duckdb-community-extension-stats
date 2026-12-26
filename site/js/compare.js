// "Compare extensions": up to five lines in one chart.
import { drawChart } from "./chart.js";
import { COLOURS, byName, colourOf, extensions, pointsOf, ranked, weeksInRange } from "./data.js";
import { $, copyText, dot, drawOptions, el } from "./dom.js";
import { SCALES, comparisonQuery, linkTo, requested, updateUrl, view } from "./view.js";

/** Start with the extensions in the address, or else the four most downloaded. */
export function chooseComparison() {
  const known = [...new Set(requested.compared)].filter((name) => byName.has(name));
  if (known.length) view.compared = withColours(known.slice(0, 5));
  view.compared ??= withColours(extensions.slice(0, 4).map(({ name }) => name));
  $("names").replaceChildren(...ranked.map(({ name }) => el("option", { value: name })));
}

/** Top extensions have the same colour as in the rest of the page. The others get those that are left. */
function withColours(names) {
  const free = COLOURS.filter((colour) => !names.some((name) => colourOf(name) === colour));
  return names.map((name) => ({ name, colour: colourOf(name) ?? free.shift() }));
}

export function drawComparison() {
  drawOptions("scale", Object.entries(SCALES), view.scale, (scale) => {
    view.scale = scale;
    drawComparison();
    keepComparison();
  });
  $("chips").replaceChildren(...view.compared.map(chip));

  const weeks = weeksInRange();
  const lines = view.compared.map(({ name, colour }) => ({ name, colour, points: pointsOf(name, weeks) }));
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
    dot(item.colour),
    `${item.name} ×`,
  );
}

/** Add an extension, in place of the last one if there are already five. */
export function addToComparison(name) {
  if (!byName.has(name)) return;
  if (!view.compared.some((item) => item.name === name)) {
    if (view.compared.length >= 5) view.compared.pop();
    const used = view.compared.map((item) => item.colour);
    const colour = [colourOf(name), ...COLOURS].find((colour) => colour && !used.includes(colour));
    view.compared.push({ name, colour });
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
