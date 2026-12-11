const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { assertRunHealth, deniedHttpStatus } = require("../scraper/run");

// A refusal listed in a source's collection.deniedStatuses is a warning: the
// run keeps that source's records and carries on. Anything else is a failure.
test("only a source's own configured refusal statuses are treated as refusals", () => {
  const refused = new Error("World Vision Careers returned HTTP 429.");
  assert.equal(deniedHttpStatus("world-vision-careers", refused), 429);
  assert.equal(deniedHttpStatus("world-vision-careers", new Error("World Vision Careers returned HTTP 503.")), 0, "other statuses still fail");
  assert.equal(deniedHttpStatus("world-vision-careers", new Error("World Vision Careers returned no country filter.")), 0, "incomplete data still fails");
  assert.equal(deniedHttpStatus("crdb-bank-careers", refused), 0, "429 is not a refusal for a source that does not list it");
  assert.equal(deniedHttpStatus("reliefweb", new Error("ReliefWeb returned HTTP 406")), 406);
});

test("a refused source is reported as preserved and does not fail the run; real failures still do", () => {
  const preserved = [{ source: "world-vision-careers", found: 0, created: 0, updated: 0, archived: 0, preserved: true }];
  const other = { source: "fursa-tanzania", found: 30 };
  assert.doesNotThrow(() => assertRunHealth([other, ...preserved], []));
  assert.throws(() => assertRunHealth([other, ...preserved], [{ source: "crdb-bank-careers", error: "CRDB careers returned HTTP 503." }]), /Some sources failed/);
});

test("a refusal is recorded as a warning before anything is saved, so no snapshot archiving can follow", () => {
  const run = readFileSync(path.join(__dirname, "..", "scraper/run.js"), "utf8");
  const loop = run.slice(run.indexOf("for (const source of enabledSources)"));
  const collect = loop.indexOf("await collect(source");
  const save = loop.search(/saveJobs\(|syncJobs\(/);
  const refusal = loop.indexOf("deniedHttpStatus(source.id, error)");
  assert.ok(collect > 0 && save > collect && refusal > save, "the adapter throws before any save; refusals are handled in that source's catch");
  assert.match(loop.slice(refusal, refusal + 600), /warnings\.push\([\s\S]*existing jobs preserved/);
  // Deadline expiry is a separate lifecycle step that runs before any source.
  assert.ok(run.indexOf("archiveExpiredJobs(prisma)") < run.indexOf("for (const source of enabledSources)"));
});
