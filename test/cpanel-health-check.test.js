const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { execFileSync } = require("node:child_process");
const path = require("node:path");

const file = path.join(__dirname, "..", "ops", "cpanel", "health-check.sh");
const script = readFileSync(file, "utf8");

test("cPanel availability monitor never touches the database, cron or GitHub", () => {
  execFileSync("bash", ["-n", file]);
  assert.match(script, /https:\/\/ajira\.daraja\.co\.tz\/api\/health\/release/);
  assert.doesNotMatch(script, /ajira\.daraja\.co\.tz\/"|career-guides|\/jobs/, "no database-backed Ajira page");
  assert.doesNotMatch(script, /\bcrontab\s+-|DATABASE_URL|GH_TOKEN|GITHUB_TOKEN|\bgh\s/);
  assert.match(script, /--max-time 20/);
  assert.match(script, /flock -n 9 \|\| exit 0/);
  assert.match(script, /umask 077/);
  // One alert per state change: down only from ok after 2 failures, recovery only from down.
  assert.match(script, /"\$status" == "ok" && "\$fails" -ge "\$FAILS_BEFORE_ALERT"/);
  assert.match(script, /if \[\[ "\$status" == "down" \]\]; then\s*\n\s*notify "Daraja Ajira has RECOVERED"/);
  assert.match(script, /tail -n 200/);
});
