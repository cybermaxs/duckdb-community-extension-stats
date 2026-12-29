// Dates, numbers and percentages as text.

export const HOUR = 60 * 60 * 1000;
export const DAY = 24 * HOUR;

const dayAndMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** "25 Dec" */
export const formatDay = (time) => dayAndMonth.format(time);

/** "25 Dec 2026" */
export const formatDate = (time) => fullDate.format(time);

const monthAndYear = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

/** "Dec 2026" */
export const formatMonth = (time) => monthAndYear.format(time);

/** "1,234,567" */
export const formatNumber = (n) => (n == null ? "–" : Math.round(n).toLocaleString("en-US"));

/** "1.23M" */
export function formatShort(n) {
  if (n >= 999_500) return Number((n / 1e6).toFixed(n < 1e7 ? 2 : 1)) + "M";
  if (n >= 1e4) return Number((n / 1e3).toFixed(n < 1e5 ? 1 : 0)) + "K";
  return formatNumber(n);
}

/** A part of the total: 0.051 is "5.1%". */
export function formatShare(ratio) {
  if (ratio >= 0.0995) return Math.round(ratio * 100) + "%";
  if (ratio >= 0.001) return (ratio * 100).toFixed(1) + "%";
  return ratio > 0 ? "<0.1%" : "0%";
}
