// Builds page elements, without a framework.

export const $ = (id) => document.getElementById(id);

/** Create an HTML element. Children that are null or false are left out. */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key in node && key !== "style") node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.filter((child) => child != null && child !== false));
  return node;
}

/** Create an SVG element. */
export function svg(tag, attributes = {}, text) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text != null) node.textContent = text;
  return node;
}

/** The small coloured square used in legends and tooltips. */
export function dot(colour) {
  const node = el("span", { className: "dot" });
  node.style.background = colour;
  return node;
}

/** A change against before: 0.24 is a green "▲ +24%". */
export function changeLabel(ratio) {
  if (ratio == null) return el("span", { className: "sub" }, "–");
  const percent = Math.round(ratio * 100);
  const size = Math.abs(percent).toLocaleString("en-US") + "%";
  if (percent > 0) return el("span", { className: "up" }, `▲ +${size}`);
  if (percent < 0) return el("span", { className: "down" }, `▼ −${size}`);
  return el("span", {}, size);
}

/** Fill a row of buttons with one pressed. options: [[value, label], ...] */
export function drawOptions(id, options, current, onPick) {
  const box = $(id);
  const buttons = options.map(([value, label], i) => {
    const onclick = () => {
      onPick(value);
      box.children[i].focus(); // Picking redraws the row, so the button that was clicked is gone.
    };
    return el("button", { type: "button", onclick, "aria-pressed": value === current }, label);
  });
  box.replaceChildren(...buttons);
}

/** Copy text, and say so on the button for two seconds. */
export async function copyText(button, text) {
  const label = (button.dataset.label ??= button.textContent); // It may still say "Copied" from the last click.
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Copied";
  } catch {
    button.textContent = "Could not copy";
  }
  setTimeout(() => (button.textContent = label), 2000);
}
