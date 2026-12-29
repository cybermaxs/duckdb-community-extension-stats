// What the visitor is looking at. It starts from the address, so any view can be shared:
//   ?ext=h3, or ?compare=gsheets,h3&range=6m&scale=linear, or ?show=new. Add &period=30 to any.

export const PERIODS = { 7: "7 days", 30: "30 days", 90: "90 days" };

export const RANGES = {
  "3m": { label: "3 months", days: 91 },
  "6m": { label: "6 months", days: 183 },
  all: { label: "Since", days: Infinity }, // js/trends.js adds the first month
};

export const SCALES = { log: "Log", linear: "Linear" };

export const TABS = {
  top: { label: "Most downloaded", colour: "--s1" },
  new: { label: "New", colour: "--s7" },
  up: { label: "Rising", colour: "--s6" },
  down: { label: "Falling", colour: "--s2" },
};

const params = new URLSearchParams(location.search);

function option(name, allowed, fallback) {
  const value = params.get(name);
  return Object.hasOwn(allowed, value) ? value : fallback;
}

/** Extension names in the address. The comparison ones are dropped once the visitor changes something. */
export const requested = {
  extension: params.get("ext"),
  compared: (params.get("compare") || "").split(",").filter(Boolean),
};

export const view = {
  period: option("period", PERIODS, "7"), // for the cards and rankings
  tab: option("show", TABS, "top"),
  rows: 10, // shown in the ranking
  range: option("range", RANGES, "6m"), // for the trends
  scale: option("scale", SCALES, "log"),
  compared: null, // up to five of { name, colour }. Chosen once there are numbers.
  usedLast: requested.compared.length ? "comparison" : "ranking", // the one in the address
};

/** "last 7 days" */
export const lastPeriod = () => `last ${PERIODS[view.period]}`;

const rankingQuery = () => (view.tab === "top" ? "" : `show=${view.tab}`);

export function comparisonQuery() {
  const names = view.compared.map((item) => item.name).join(",");
  return `compare=${names}&range=${view.range}` + (view.scale === "linear" ? "&scale=linear" : "");
}

export function linkTo(query) {
  const url = new URL(location.href);
  url.hash = "";
  url.search = [query, view.period !== "7" && `period=${view.period}`].filter(Boolean).join("&");
  return url.href;
}

export function setUrl(query) {
  try {
    history.replaceState(null, "", linkTo(query));
  } catch {
    // Browsers may refuse, for example after too many changes. The page works without it.
  }
}

/** Put the ranking or the comparison in the address: the one just used, or else the one used last. */
export function updateUrl(used = view.usedLast) {
  view.usedLast = used;
  setUrl(used === "comparison" ? comparisonQuery() : rankingQuery());
}
