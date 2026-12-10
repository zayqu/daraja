// Loaded before every test file (package.json "test"): the URL guard
// (lib/url-safety.cjs) resolves names, and tests must not depend on real DNS.
// Every name resolves to a public documentation-free address unless a test
// installs its own resolver; tests of the guard itself pass `lookup`.
const urlSafety = require("../../lib/url-safety.cjs");

urlSafety.setDefaultLookupForTests(async () => [{ address: "93.184.215.14", family: 4 }]);
