#!/usr/bin/env node
// Bleeding Debts 316 agency desk: one checked list, three actions a day.
//   node scripts/agency/agency.mjs today          three best actions now, plus dates coming up
//   node scripts/agency/agency.mjs list [kind]    everything
//   node scripts/agency/agency.mjs set <id> <ready|watch|sent|won|lost|skip> [note]
//   node scripts/agency/agency.mjs check          validate the list (exit 1 on a problem)
//   node scripts/agency/agency.mjs --self-test
import fs from "node:fs";
import { pathToFileURL } from "node:url";

const FILE = "data/agency/opportunities.json";
export const KINDS = ["foundation", "royalties", "sales", "sync", "grant", "contest", "press", "radio", "trading"];
export const STATUS = ["ready", "watch", "sent", "won", "lost", "skip"];
const DAY = 864e5, FOLLOW_UP = 10, RECHECK = 60;
const days = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
const SCAM = /guaranteed (return|profit|payout|placement|win|streams|plays)|risk[- ]free profit|double your|seed phrase|private key|pay .{0,20}(release|unlock) .{0,20}(funds|prize|winnings)/i;

export function check(items, today) {
  const errs = [], ids = new Set(items.map((x) => x.id));
  if (ids.size !== items.length) errs.push("duplicate id");
  for (const x of items) {
    const bad = (m) => errs.push(`${x.id}: ${m}`);
    if (!/^https:\/\//.test(x.url)) bad("needs an https link");
    if (!KINDS.includes(x.kind)) bad(`unknown kind ${x.kind}`);
    if (!STATUS.includes(x.status)) bad(`unknown status ${x.status}`);
    if (!x.next) bad("needs a next action");
    for (const k of ["fit", "value", "effort"]) if (!(x[k] >= 0 && x[k] <= 5)) bad(`${k} must be 0 to 5`);
    for (const k of ["checked", "deadline", "opens"]) if (x[k] && Number.isNaN(Date.parse(x[k]))) bad(`${k} is not a date`);
    for (const a of x.after) if (!ids.has(a)) bad(`waits for unknown ${a}`);
    if (SCAM.test(`${x.name} ${x.next} ${x.note}`) && x.status !== "skip") bad("scam wording: verify or skip");
    if (x.deadline && days(today, x.deadline) < 0 && x.status === "ready") bad("deadline has passed");
  }
  return errs;
}

export function rank(items, today, { travel = false } = {}) {
  const done = new Set(items.filter((x) => ["sent", "won"].includes(x.status)).map((x) => x.id));
  return items
    .filter((x) => (x.status === "ready" || (x.status === "watch" && x.opens && days(x.opens, today) >= 0)) && x.owner !== "site")
    .filter((x) => (travel || x.remote) && x.fit > 0 && x.after.every((a) => done.has(a)) && !(x.deadline && days(today, x.deadline) < 0))
    .map((x) => {
      const left = x.deadline ? days(today, x.deadline) : null;
      return { ...x, score: (x.fit * x.value) / Math.max(1, x.effort) + (x.kind === "foundation" ? 10 : x.kind === "royalties" ? 10 : 0) + (left !== null && left <= 30 ? 8 : 0) };
    })
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

// Three actions of different kinds, so a day is never all paperwork.
export function pick(items, now, n = 3) {
  const all = rank(items, now), first = all.filter((x, i) => all.findIndex((y) => y.kind === x.kind) === i);
  return [...first, ...all.filter((x) => !first.includes(x))].slice(0, n);
}

export function followUps(items, today) { return items.filter((x) => x.status === "sent" && x.sent && !x.followedUp && ["press", "radio"].includes(x.kind) && days(x.sent, today) >= FOLLOW_UP); }

function today(items, now) {
  const top = pick(items, now), out = [`# Today (${now})`, ""];
  top.forEach((x, i) => out.push(`${i + 1}. ${x.name}: ${x.next}`, `   ${x.url}  (cost: ${x.cost})`));
  if (!top.length) out.push("Nothing to do today.");
  const fu = followUps(items, now);
  if (fu.length) out.push("", "One polite follow-up is due:", ...fu.map((x) => `- ${x.name}`));
  const soon = items.flatMap((x) => [["look again", x.opens], ["closes", x.deadline]].filter(([, d]) => d && days(now, d) >= 0 && days(now, d) <= 45 && x.status !== "skip").map(([w, d]) => `- ${d}: ${x.name} (${w})`)).sort();
  if (soon.length) out.push("", "Coming up:", ...soon);
  const travel = rank(items, now, { travel: true }).filter((x) => !x.remote);
  if (travel.length) out.push("", `Needs travel or a live show: ${travel.map((x) => x.name).join("; ")}`);
  const old = items.filter((x) => x.status !== "skip" && days(x.checked, now) > RECHECK);
  if (old.length) out.push("", `Recheck the official page first (over ${RECHECK} days old): ${old.map((x) => x.id).join(", ")}`);
  return out.join("\n");
}

function selfTest() {
  let fail = 0;
  const ok = (l, c) => { console.log(`${c ? "ok  " : "FAIL"} ${l}`); if (!c) fail++; };
  const x = (id, o = {}) => ({ id, name: id, kind: "press", url: "https://e.org", cost: "free", status: "ready", deadline: null, opens: null, remote: true, fit: 4, value: 4, effort: 2, after: [], next: "do", checked: "2027-01-01", note: "", ...o });
  const T = "2027-01-01", ids = (l) => rank(l, T).map((i) => i.id).join();
  ok("easier work ranks first", ids([x("hard", { effort: 5 }), x("easy", { effort: 1 })]) === "easy,hard");
  ok("closing soon beats equal work", ids([x("a"), x("b", { deadline: "2027-01-10" })]) === "b,a");
  ok("past deadline is hidden and flagged", ids([x("a", { deadline: "2026-12-01" })]) === "" && check([x("a", { deadline: "2026-12-01" })], T).length === 1);
  ok("a day mixes kinds", pick([x("a", { effort: 1 }), x("b", { effort: 1 }), x("c", { kind: "sales", effort: 5 })], T, 2).map((i) => i.id).join() === "a,c");
  ok("radio waits for royalties", ids([x("r", { after: ["u"] }), x("u", { effort: 5 })]) === "u" && ids([x("r", { after: ["u"] }), x("u", { status: "sent" })]) === "r");
  ok("travel items stay out", ids([x("t", { remote: false })]) === "");
  ok("site-owned items are not pitched twice", ids([x("s", { owner: "site" })]) === "");
  ok("watched items appear when they open", ids([x("w", { status: "watch", opens: "2027-01-01" }), x("z", { status: "watch", opens: "2027-02-01" })]) === "w");
  ok("scam wording is flagged", check([x("s", { note: "Guaranteed returns daily" })], T).length === 1);
  ok("follow-up after 10 days, once", followUps([x("a", { status: "sent", sent: "2026-12-20" }), x("b", { status: "sent", sent: "2026-12-28" }), x("c", { status: "sent", sent: "2026-12-01", followedUp: true })], T).map((i) => i.id).join() === "a");
  if (fail) process.exit(1);
  console.log("self-test passed");
}

function main([cmd = "today", ...a]) {
  if (cmd === "--self-test") return selfTest();
  const now = new Date().toISOString().slice(0, 10), db = JSON.parse(fs.readFileSync(FILE, "utf8"));
  if (cmd === "today") return console.log(today(db.items, now));
  if (cmd === "list") return db.items.filter((x) => !a[0] || x.kind === a[0]).forEach((x) => console.log(`${x.status.padEnd(6)} ${x.kind.padEnd(10)} ${x.id.padEnd(16)} ${x.name}${x.owner ? " [site hive]" : ""}`));
  if (cmd === "check") { const e = check(db.items, now); if (e.length) { console.error(e.join("\n")); process.exit(1); } return console.log(`${db.items.length} opportunities, all valid`); }
  if (cmd === "set") {
    const x = db.items.find((i) => i.id === a[0]);
    if (!x || !STATUS.includes(a[1])) { console.error(`usage: set <id> <${STATUS.join("|")}> [note]`); process.exit(1); }
    if (a[1] === "sent" && x.status === "sent") x.followedUp = true;
    else if (a[1] === "sent") x.sent = now;
    x.status = a[1];
    if (a[2]) x.note = `${x.note} ${now}: ${a.slice(2).join(" ")}`.trim();
    db.updated = now;
    fs.writeFileSync(FILE, JSON.stringify(db, null, 1) + "\n");
    return console.log(`${x.name}: ${x.status}`);
  }
  console.error("commands: today, list, set, check, --self-test");
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
