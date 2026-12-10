const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { assessUsage, message, shouldNotify, stateFile } = require("../scripts/neon-usage-check.js");

const period = {
  consumption_period_start: "2026-12-01T00:00:00Z",
  consumption_period_end: "2027-01-01T00:00:00Z",
};

test("Neon usage: real 10 Dec 2026 figures project past the allowance", () => {
  const result = assessUsage(
    { ...period, compute_time_seconds: 117421, active_time_seconds: 463348 },
    new Date("2026-12-10T11:50:00Z")
  );
  assert.equal(result.used, 32.62);
  assert.equal(result.perDay, 3.44);
  assert.equal(result.awakeHoursPerDay, 13.6);
  assert.equal(result.level, "projected");
  assert.match(message(result).text, /^ALERT: .*projected 106\.5/);
});

test("Neon usage: alert at 80, urgent at 90, quiet when on course", () => {
  const at = new Date("2026-12-25T00:00:00Z");
  assert.equal(assessUsage({ ...period, compute_time_seconds: 80 * 3600 }, at).level, "alert");
  assert.equal(assessUsage({ ...period, compute_time_seconds: 90 * 3600 }, at).level, "urgent");
  assert.match(message(assessUsage({ ...period, compute_time_seconds: 90 * 3600 }, at)).text, /^URGENT:/);
  const ok = assessUsage({ ...period, compute_time_seconds: 20 * 3600 }, new Date("2026-12-10T00:00:00Z"));
  assert.equal(ok.level, "ok");
  assert.equal(message(ok).annotation, "notice");
  assert.throws(() => assessUsage({ compute_time_seconds: 1 }, at), /usage period/);
});

test("Neon usage workflow reads the API only, daily, with least privilege", () => {
  const workflow = readFileSync(path.join(__dirname, "..", ".github/workflows/neon-usage.yml"), "utf8");
  const script = readFileSync(path.join(__dirname, "..", "scripts/neon-usage-check.js"), "utf8");
  assert.match(workflow, /cron: "23 4 \* \* \*"/);
  assert.match(workflow, /permissions:\n  contents: read/);
  assert.match(workflow, /NEON_API_KEY: \$\{\{ secrets\.NEON_API_KEY \}\}/);
  assert.doesNotMatch(workflow, /DATABASE_URL/, "never connects to the database");
  assert.doesNotMatch(script, /prisma|DATABASE_URL/);
  assert.match(script, /console\.neon\.tech\/api\/v2\/projects\//);
});

test("Neon usage: one notification per escalation, reset each billing period", () => {
  assert.equal(shouldNotify("projected", "ok"), true);
  assert.equal(shouldNotify("projected", "projected"), false, "same alert is not repeated");
  assert.equal(shouldNotify("alert", "projected"), true);
  assert.equal(shouldNotify("urgent", "alert"), true);
  assert.equal(shouldNotify("alert", "urgent"), false);
  assert.equal(shouldNotify("ok", "projected"), false);
  assert.match(stateFile(".neon-usage", "2026-12-01T00:00:00Z"), /level-2026-12$/);
  const workflow = readFileSync(path.join(__dirname, "..", ".github/workflows/neon-usage.yml"), "utf8");
  assert.match(workflow, /actions\/cache\/restore@v4[\s\S]*node scripts\/neon-usage-check\.js[\s\S]*if: always\(\)\s*\n\s*uses: actions\/cache\/save@v4/);
});
