// The search box: names first, then descriptions.
import { ranked } from "./data.js";
import { openDetail } from "./detail.js";
import { $, el } from "./dom.js";
import { formatShort } from "./format.js";

const input = $("find");
const list = $("found");
let matches = [];
let selected = 0;

/** How well an extension matches. Lower is better, and null is no match. */
function score({ name, description }, query) {
  const asName = query.replace(/[\s-]+/g, "_");
  if (name === asName) return 0;
  if (name.startsWith(asName)) return 1;
  if (name.includes(asName)) return 2;
  const text = `${name} ${description || ""}`.toLowerCase();
  return query.split(/\s+/).every((word) => text.includes(word)) ? 3 : null;
}

function search() {
  const query = input.value.trim().toLowerCase();
  selected = 0;
  matches = !query
    ? []
    : ranked
        .map((extension) => ({ extension, score: score(extension, query) }))
        .filter((match) => match.score != null)
        .sort((a, b) => a.score - b.score || b.extension.downloads - a.extension.downloads)
        .slice(0, 8)
        .map((match) => match.extension);
  if (query) showList();
  else hideList();
}

function showList() {
  list.hidden = false;
  input.setAttribute("aria-expanded", true);
  if (matches.length) {
    list.replaceChildren(...matches.map(result));
    input.setAttribute("aria-activedescendant", `o${selected}`);
  } else {
    list.replaceChildren(el("li", { className: "none sub" }, "No extension matches. Try another word."));
    input.removeAttribute("aria-activedescendant");
  }
}

function hideList() {
  list.hidden = true;
  input.setAttribute("aria-expanded", false);
  input.removeAttribute("aria-activedescendant");
}

function result(extension, i) {
  return el(
    "li",
    {
      role: "option",
      id: `o${i}`,
      "aria-selected": i === selected,
      onclick: () => choose(extension),
    },
    el("b", { className: "clip" }, extension.name),
    el("span", { className: "sub" }, formatShort(extension.downloads)),
    el("span", { className: "sub clip" }, extension.description || ""),
  );
}

function choose(extension) {
  input.value = "";
  hideList();
  input.blur();
  openDetail(extension.name);
}

input.oninput = search;
input.onfocus = search;
input.onblur = hideList;
// Keep the focus in the box during a click, or the list would be hidden before the click ends.
list.onmousedown = (event) => event.preventDefault();

input.onkeydown = (event) => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (event.key === "Enter" && matches[selected]) {
    event.preventDefault();
    choose(matches[selected]);
  } else if (event.key === "Escape") {
    input.value = "";
    search(); // Also forgets the matches, or Enter would open the first one.
  } else if (step && matches.length) {
    event.preventDefault();
    selected = (selected + step + matches.length) % matches.length;
    showList();
    list.children[selected].scrollIntoView({ block: "nearest" });
  }
};

// "/" jumps to the search box.
addEventListener("keydown", (event) => {
  const isTyping = /INPUT|TEXTAREA/.test(document.activeElement.tagName);
  if (event.key !== "/" || event.metaKey || event.ctrlKey || isTyping || $("detail").open) return;
  event.preventDefault();
  input.focus();
});
