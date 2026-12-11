const test = require("node:test");
const assert = require("node:assert/strict");
const { ageHours, formatAge, verdict, forecastSummary } = require("../weekend-verdict.js");

const now = Date.parse("2026-12-11T15:00:00Z");
const trails = [{ id: "forbush" }, { id: "vasa" }];
const open = {
  trailId: "forbush",
  trails,
  report: "open",
  reportTime: "2026-12-11T09:00:00Z",
  operatorConfirmed: true,
  forecastChecked: true,
  now
};

test("missing operator report stays CAUTION and unverified", () => {
  const result = verdict({ trailId: "forbush", trails, report: "unknown", now });
  assert.equal(result.state, "caution");
  assert.match(result.detail, /Missing status is unverified/);
});
test("unconfirmed open report cannot produce GO", () => {
  const result = verdict({ ...open, operatorConfirmed: false });
  assert.equal(result.state, "caution");
});
test("confirmed current closure produces NO-GO", () => {
  const result = verdict({ ...open, report: "closed", forecastChecked: false });
  assert.equal(result.state, "no-go");
});
test("confirmed open report plus checked forecast and access produces GO", () => {
  assert.equal(verdict(open).state, "go");
});
test("unknown trail cannot produce a verdict even with positive inputs", () => {
  assert.equal(verdict({ ...open, trailId: "not-in-dataset" }).state, "caution");
});
test("missing, invalid, and future report times stay CAUTION", () => {
  assert.equal(verdict({ ...open, reportTime: "" }).state, "caution");
  assert.equal(verdict({ ...open, reportTime: "not-a-time" }).state, "caution");
  assert.equal(verdict({ ...open, reportTime: "2026-12-12T15:00:00Z" }).state, "caution");
});
test("older report is age-labelled and needs explicit currentness confirmation", () => {
  const reportTime = new Date(now - 37 * 3600000).toISOString();
  const unconfirmed = verdict({ ...open, reportTime, operatorConfirmed: false });
  const confirmed = verdict({ ...open, reportTime });
  assert.equal(unconfirmed.state, "caution");
  assert.equal(confirmed.state, "go");
  assert.match(formatAge(ageHours(reportTime, now)), /1d 13h/);
});
test("forecast missing is unavailable, never silently rendered as zero", () => {
  const summary = forecastSummary({ weekend: { available: false, reason: "missing" } }, now);
  assert.match(summary, /forecast unavailable/i);
  assert.match(summary, /not zero/i);
  assert.doesNotMatch(summary, /0\.0/);
});
test("partial forecast preserves a real zero and labels missing values unavailable", () => {
  const summary = forecastSummary({
    forecastReceivedAt: now - 3 * 3600000,
    weekend: {
      available: true,
      saturday: { label: "Saturday", dailySnow: null, dailyRain: 0, maxToday: 28 },
      sunday: { label: "Sunday", dailySnow: 1.2, dailyRain: null, maxToday: 31 }
    }
  }, now);
  assert.match(summary, /Saturday: unavailable modeled snow · 0\.0" modeled rain/);
  assert.match(summary, /Sunday: 1\.2" modeled snow · unavailable modeled rain/);
  assert.match(summary, /received 3h ago/);
});
test("future or invalid report timestamps have no age", () => {
  assert.equal(ageHours("2026-12-12T15:00:00Z", now), null);
  assert.equal(ageHours("invalid", now), null);
  assert.match(formatAge(null), /unverified/);
});
