#!/usr/bin/env node
// Snapshot a GitHub user's public contribution calendar into data/contributions.json.
// The site reads that file, so visitors' browsers never call GitHub or a third party.
//
//   node scripts/fetch-contributions.mjs [username] [year]
//
// Defaults: salahadin-hassen, the current year. No dependencies (Node 18+).
import { writeFile, mkdir } from "node:fs/promises";

const user = process.argv[2] || "salahadin-hassen";
const year = Number(process.argv[3]) || new Date().getFullYear();
const url = `https://github.com/users/${encodeURIComponent(user)}/contributions?from=${year}-01-01&to=${year}-12-31`;

const res = await fetch(url, { headers: { "User-Agent": "portfolio-contributions-snapshot" } });
if (!res.ok) {
  console.error(`GitHub responded ${res.status} for ${url}`);
  process.exit(1);
}
const html = await res.text();

// Day cells: id -> { date, level }
const cells = new Map();
for (const m of html.matchAll(/<td\b[^>]*class="ContributionCalendar-day"[^>]*>/g)) {
  const tag = m[0];
  const date = /data-date="([\d-]+)"/.exec(tag)?.[1];
  const id = /\sid="([^"]+)"/.exec(tag)?.[1];
  const level = Number(/data-level="(\d)"/.exec(tag)?.[1] ?? 0);
  if (date && id) cells.set(id, { date, level, count: 0 });
}

// Tooltips carry the counts: "3 contributions on March 2nd." / "No contributions on ..."
for (const m of html.matchAll(/<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>([^<]*)<\/tool-tip>/g)) {
  const cell = cells.get(m[1]);
  if (!cell) continue;
  const n = /^(\d[\d,]*) contribution/.exec(m[2].trim());
  cell.count = n ? Number(n[1].replace(/,/g, "")) : 0;
}

const days = [...cells.values()]
  .filter((d) => d.date.startsWith(String(year)))
  .sort((a, b) => a.date.localeCompare(b.date));

if (!days.length) {
  console.error("No contribution cells found; GitHub's markup may have changed.");
  process.exit(1);
}

const total = days.reduce((s, d) => s + d.count, 0);
const out = { user, year, total, fetchedAt: new Date().toISOString(), days };
await mkdir(new URL("../data/", import.meta.url), { recursive: true });
await writeFile(new URL("../data/contributions.json", import.meta.url), JSON.stringify(out) + "\n");
console.log(`${user}: ${total} contributions in ${year} across ${days.length} days -> data/contributions.json`);
