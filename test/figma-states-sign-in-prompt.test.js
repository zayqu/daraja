const test = require("node:test");
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const path = require("node:path");

async function read(relativePath) {
  return readFile(path.join(__dirname, "..", relativePath), "utf8");
}

test("Figma states share one StatePanel: error, offline, no results and load errors", async () => {
  const panel = await read("components/ui/StatePanel.js");
  const error = await read("app/error.js");
  const jobs = await read("app/jobs/JobsPageClient.js");
  const detail = await read("app/jobs/[id]/JobDetailPageClient.js");
  const icons = await read("components/ui/NavIcon.js");

  assert.match(panel, /onAction \? \(/);
  assert.match(panel, /<NavIcon name=\{mark\} size=\{40\} \/>/);
  for (const name of ["public", "tune", "error"]) assert.match(icons, new RegExp(`\\n  ${name}: "M`));

  // Error boundary: "Something went wrong", or "You are offline" without promising offline pages.
  assert.match(error, /^"use client";/);
  assert.match(error, /navigator\.onLine === false/);
  assert.match(error, /onAction=\{\(\) => reset\(\)\}/);
  assert.doesNotMatch(error, /still open offline/);

  assert.match(jobs, /title=\{t\("No jobs match yet"\)\}/);
  assert.match(jobs, /actionHref="#job-alerts-title"/);
  assert.match(jobs, /onAction=\{fetchJobs\}/);
  assert.match(detail, /onAction=\{fetchJob\}/);
});

test("signed-out Save and Apply open the sign-in prompt with only configured providers", async () => {
  const prompt = await read("components/auth/SignInPrompt.js");
  const save = await read("components/SaveJobButton.js");
  const apply = await read("components/ApplySheet.js");
  const page = await read("app/jobs/[id]/page.js");
  const action = await read("app/actions/sign-in.js");

  // Owner rule D-041 order; providers come from the server's configured list.
  assert.match(prompt, /SOCIAL_ORDER = \["google", "apple", "linkedin"\]/);
  assert.match(prompt, /providers\.includes\(provider\)/);
  assert.match(prompt, /<dialog/);
  assert.match(prompt, /showModal\(\)/);
  assert.match(prompt, /method=email/);
  assert.match(prompt, /Not now, keep exploring/);
  assert.doesNotMatch(prompt, /Welcome back/i);
  assert.match(page, /signInProviders=\{authProviders\}/);

  assert.match(save, /setPrompt\(true\)/);
  assert.doesNotMatch(save, /router\.push\(`\/auth\/signin/);
  assert.match(apply, /<SignInChoices reason="apply"/);

  // The server action checks both browser-supplied arguments.
  assert.match(action, /^"use server";/);
  assert.match(action, /if \(!authProviders\.includes\(provider\)\) throw/);
  assert.match(action, /safeRedirectPath\(callbackUrl, "\/account"\)/);
});

test("the new state and prompt text has Kiswahili", async () => {
  const { translate } = await import(path.join(__dirname, "..", "lib", "i18n.js"));
  for (const text of [
    "No jobs match yet",
    "Something went wrong",
    "You are offline",
    "Save this job",
    "Apply in one tap",
    "Use email instead",
    "Not now, keep exploring",
    "Free. No CV needed to start.",
  ]) {
    assert.notEqual(translate("sw", text), text, text);
  }
});

test("candidate dashboard pages have Kiswahili for every translated string", async () => {
  const { translate } = await import(path.join(__dirname, "..", "lib", "i18n.js"));
  const same = new Set();
  for (const file of [
    "app/account/page.js",
    "app/account/jobs/page.js",
    "app/account/profile/page.js",
    "app/account/settings/page.js",
    "components/WithdrawApplicationButton.js",
    "components/PasswordResetButton.js",
    "components/dashboard/DashboardUi.js",
  ]) {
    const source = await read(file);
    assert.match(source, /getServerT\(\)|useT\(\)|translate\(locale|t = \(text/, file);
    for (const match of source.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) {
      const key = JSON.parse(`"${match[1]}"`);
      if (!same.has(key)) assert.notEqual(translate("sw", key), key, `${file}: ${key}`);
    }
  }
});

test("no native browser dialogs; one shared Daraja dialog", async () => {
  const { readdir } = require("node:fs/promises");
  async function walk(dir) {
    const out = [];
    for (const entry of await readdir(path.join(__dirname, "..", dir), { withFileTypes: true })) {
      const rel = `${dir}/${entry.name}`;
      if (entry.isDirectory()) out.push(...(await walk(rel)));
      else if (rel.endsWith(".js")) out.push(rel);
    }
    return out;
  }
  for (const file of [...(await walk("app")), ...(await walk("components"))]) {
    assert.doesNotMatch(await read(file), /window\.(alert|confirm|prompt)\(/, file);
  }
  const dialog = await read("components/ui/useDialog.js");
  assert.match(dialog, /showModal\(\)/);
  assert.doesNotMatch(dialog, /<form/);
});

test("English mode shows English greetings; Kiswahili lives in the dictionary", async () => {
  const { translate } = await import(path.join(__dirname, "..", "lib", "i18n.js"));
  assert.equal(translate("sw", "Hello, {name}.", { name: "Asha" }), "Habari, Asha.");
  assert.equal(translate("en", "Hello, {name}.", { name: "Asha" }), "Hello, Asha.");
  assert.equal(translate("sw", "Welcome, {company}", { company: "X" }), "Karibu, X");
  assert.equal(translate("sw", "Work and opportunity,"), "Kazi na fursa,");
  for (const file of ["app/admin/page.js", "app/employer/page.js", "app/account/page.js", "components/auth/AuthLayout.js", "components/ui/MobileDock.js", "app/page.js"]) {
    const s = await read(file);
    assert.doesNotMatch(s, /"Habari, Admin"|`Karibu, |t\("Kazi na fursa,"\)|"Kazi na fursa Tanzania"|t\("Karibu! /, file);
  }
  assert.match(await read("components/ui/MobileDock.js"), /<AppearanceSetting \/>/);
});
