const test = require("node:test");
const assert = require("node:assert/strict");
const { collectDiscoveryFeedJobs, parseDiscoveryFeed, officialLinkFrom } = require("../scraper/sources/discovery-feed");
const { prepareVerifiedVacancies } = require("../scraper/lib/verified-publication");
const { decidePublication } = require("../scraper/lib/job-policy");
const SOURCE = require("../scraper/config/source-catalog.json").sources.find(s => s.id === "fursa-tanzania");
const NOW = new Date("2026-11-16T12:00:00Z");
function item({ title = "Digital Marketing Professional Job Vacancy at SBC Tanzania Limited", company = "SBC Tanzania Limited", location = "Dar es Salaam, Tanzania", url = "https://fursa.co.tz/job/sbc-marketing/", content = '<p>Application Deadline: 19th November 2026</p><a href="mailto:sbc-recruitment@sbc.co.tz">Apply</a>' } = {}) {
  return `<item><title>${title}</title><link>${url}</link><job_listing:company>${company}</job_listing:company><job_listing:location>${location}</job_listing:location><job_listing:job_type>Full Time</job_listing:job_type><content:encoded><![CDATA[${content}]]></content:encoded></item>`;
}
function feed(items) { return `<rss xmlns:job_listing="https://wpjobmanager.com" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>${items}</channel></rss>`; }
function parse(xml, source = SOURCE) { return parseDiscoveryFeed(xml, source, { now: NOW }); }
test("SBC-style email vacancy retains position, employer, source and deadline for review", () => {
  const [job] = parse(feed(item()));
  assert.equal(job.title, "Digital Marketing Professional");
  assert.equal(job.company, "SBC Tanzania Limited");
  assert.equal(job.applicationUrl, "mailto:sbc-recruitment@sbc.co.tz");
  assert.equal(job.sourceUrl, "https://fursa.co.tz/job/sbc-marketing/");
  assert.equal(job.deadline.toISOString().slice(0, 10), "2026-11-19");
  assert.equal(job.type, "FULL_TIME");
  assert.match(job.description, /Job position\n+Digital Marketing Professional/);
  assert.doesNotMatch(job.description, /Discovery lead|administrator must verify/);
  const prepared = prepareVerifiedVacancies([job], NOW);
  assert.equal(prepared.held.length, 1);
  assert.equal(decidePublication(prepared.jobs[0], SOURCE.id).status, "PENDING_REVIEW");
  assert.equal(job.originalEvidence, null);
});
test("discovery keeps available source details in a draft without inventing a deadline", () => {
  const [job] = parse(feed(item({content:'<p>A lengthy original employer description that must not be copied into a public job.</p>'})));
  assert.equal(job.deadline, null);
  assert.equal(job.applicationUrl, null);
  assert.match(job.description, /lengthy original/);
  assert.doesNotMatch(job.description, /Application deadline|verified vacancy|official notice/);
  assert.equal(decidePublication(job, SOURCE.id).status, "PENDING_REVIEW");
});

function cafeAdvert() {
  return `<h1>Front of House Team Member at Example Café</h1>
    <p><strong>Organization:</strong> Example Café<br>
    <strong>Position:</strong> Front of House Team Member<br>
    <strong>Location:</strong> Shinyanga<br>
    <strong>Employment Type:</strong> Full-Time</p>
    <h2>Job Overview</h2><p>Help guests enjoy their visit and keep the café welcoming.</p>
    <h2>Key Responsibilities</h2><ul>
      <li>Greet guests and answer their questions.</li>
      <li>Prepare the drinks ordered by guests.</li>
      <li>Serve food and beverages at tables.</li>
      <li>Clear tables after guests leave.</li>
      <li>Keep the dining area and work spaces clean.</li>
      <li>Cash handling.</li></ul>
    <h2>Qualifications &amp; Requirements</h2>
    <p>Experience in hospitality is preferred, though not necessary; training is provided.</p>
    <p>Availability: Work Monday–Sunday between 5:00 AM and 9:00 PM.</p>
    <h2>What Example Café Offers</h2><ul>
      <li>Flexible shifts around study commitments.</li>
      <li>Training and opportunities to develop within the team.</li></ul>
    <h2>How to Apply</h2><p>Send your application through the employer's careers portal.</p>
    <a href="https://careers.example.co.tz/jobs/3254">Apply online</a>`;
}

test("full café advert becomes a complete structured draft, keeping every duty and requirement", () => {
  const [job] = parse(feed(item({ title: "Front of House Team Member Job Vacancy at Example Café", company: "Example Café", content: cafeAdvert() })));
  assert.match(job.description, /Job position\n+Front of House Team Member/);
  assert.match(job.description, /Hiring organization\n+Example Café/);
  assert.match(job.description, /Responsibilities\n/);
  assert.match(job.description, /Qualifications\n/);
  assert.match(job.description, /Benefits\n/);
  assert.match(job.description, /Working hours\n/);
  assert.match(job.description, /Application requirements\n/);
  for (const detail of ["Keep the dining area and work spaces clean.", "Cash handling.", "preferred, though not necessary", "Monday–Sunday between 5:00 AM and 9:00 PM", "Flexible shifts around study commitments", "employer's careers portal"]) {
    assert.ok(job.description.includes(detail), detail);
  }
  assert.equal(job.deadline, null);
  assert.equal(job.applicationUrl, "https://careers.example.co.tz/jobs/3254");
  assert.doesNotMatch(job.description, /Discovery lead|administrator must verify|verified vacancy|official notice|<[^>]+>|https:\/\//);
  assert.equal(job.originalEvidence, null);
  assert.equal(prepareVerifiedVacancies([job], NOW).held.length, 1);
});

test("description drafts retain whole requirements and do not confuse optional experience with a minimum", () => {
  const detail = "Applicants may demonstrate their skills through study, voluntary work, personal projects, or employment; previous paid experience is optional and no particular number of years is required.";
  const [job] = parse(feed(item({ content: `<h2>Qualifications and Requirements</h2><p>${detail}</p>` })));
  assert.ok(job.description.includes(detail));
  assert.doesNotMatch(job.description, /…/);
  assert.equal(job.experienceMinYears, null);
  assert.equal(job.experienceMaxYears, null);
});

test("feed metadata and promotional markup do not become job duties or verification claims", () => {
  const content = cafeAdvert() + '<script>stolenCredentials()</script><div class="code-block">Buy a premium CV package.</div><nav>Other unrelated vacancies</nav>';
  const [job] = parse(feed(item({ content })));
  assert.doesNotMatch(job.description, /Organization:|Position:|Employment Type:|stolenCredentials|premium CV|unrelated vacancies/);
  assert.match(job.description, /Keep the dining area/);
});

test("descriptions and moderation notes remain separate, even when source automatic publication is enabled", () => {
  const source = { ...SOURCE, publishPolicy: { ...SOURCE.publishPolicy, autoPublish: true } };
  const [job] = parse(feed(item({ content: cafeAdvert() + '<p>Application Deadline: 19 November 2026</p>' })), source);
  assert.match(job.description, /Application deadline\n+19 November 2026/);
  assert.doesNotMatch(job.description, /must verify|Needs review|Discovery lead/);
  assert.ok(job.reviewReasons.some(reason => /original employer|employer notice/.test(reason)));
  const { configurePolicy } = require("../scraper/lib/job-policy");
  try {
    configurePolicy({ sources: [source] });
    assert.equal(decidePublication(prepareVerifiedVacancies([job], NOW).jobs[0], source.id).status, "PENDING_REVIEW");
  } finally {
    configurePolicy({ sources: require("../scraper/config/source-catalog.json").sources });
  }
});

test("full source content stays within a bounded feed read and refreshes the same source identity", () => {
  const [first] = parse(feed(item()));
  const [refreshed] = parse(feed(item({ content: cafeAdvert() })));
  assert.equal(refreshed.sourceId, first.sourceId);
  assert.match(refreshed.description, /Keep the dining area/);
});

test("numeric requirements and shift times are retained, while an empty source stays flagged", () => {
  const [job] = parse(feed(item({ content: '<h2>Requirements</h2><ul><li>2 years of experience in a related role.</li><li>5:00 AM starts are part of the working schedule.</li></ul>' })));
  assert.match(job.description, /2 years of experience/);
  assert.match(job.description, /5:00 AM starts/);
  const [empty] = parse(feed(item({ content: '<p>Application Deadline: 19 November 2026</p><a href="mailto:jobs@example.co.tz">Apply</a>' })));
  assert.match(empty.reviewReasons.join(" "), /does not include a substantive role description/);
  assert.doesNotMatch(empty.description, /Job description|• Apply/);
});
test("expired, non-vacancy, missing employer, foreign and off-board records are excluded", () => {
  const result = parse(feed([
    item({content:'Application Deadline: 12 November 2026'}),
    item({title:'Names Called for Interview'}), item({company:''}),
    item({location:'Lagos, Nigeria'}), item({url:'https://elsewhere.example/job/x'}),
  ].join('')));
  assert.equal(result.length, 0);
  assert.equal(result.health.skipped, 5);
  assert.equal(result.health.preserveExisting, true);
  assert.equal(result.health.archiveEmptySnapshot, false);
});
test("duplicate feed items retain a stable source identity and bounded item count", () => {
  const xml = feed(item()+item());
  assert.equal(parse(xml).length, 1);
  assert.equal(parse(xml)[0].sourceId, parse(xml)[0].sourceId);
  assert.equal(parse(xml,{...SOURCE,feed:{...SOURCE.feed,maxItems:1}}).health.discovered,1);
});
test("payment-risk wording remains visible to existing scam rejection", () => {
  const [job] = parse(feed(item({content:'<p>Applicants must pay application fee TZS 5000.</p>'})));
  assert.equal(decidePublication(job,SOURCE.id).status, 'REJECTED');
});
test("application candidates reject private destinations, credentials, scripts and social links", () => {
  const base='https://fursa.co.tz/job/x/';
  for (const href of ['https://127.0.0.1/apply','https://[::1]/apply','https://172.16.2.3/apply','https://user:password@example.com/apply','javascript:alert(1)','https://wa.me/123']) {
    assert.equal(officialLinkFrom(`<a href="${href}">Apply</a>`,base),null);
  }
  assert.equal(officialLinkFrom('<a href="https://jobs.lever.co/company/123">Apply</a>',base),'https://jobs.lever.co/company/123');
});
test("collector performs only one bounded same-host feed read and never visits candidate links", async () => {
  const calls=[];
  const jobs = await collectDiscoveryFeedJobs(SOURCE,{now:NOW,fetchFn:async(url,options)=>{calls.push({url,options}); return {ok:true,text:async()=>feed(item())};}});
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,SOURCE.feed.url);
  // Redirects are never followed (shared guard, manual mode with no hops).
  assert.equal(calls[0].options.redirect,'manual');
  await assert.rejects(collectDiscoveryFeedJobs(SOURCE,{now:NOW,fetchFn:async()=>({ok:false,status:302,headers:{get:()=> 'https://169.254.169.254/'}})}),/Too many redirects|HTTP 302/);
  assert.equal(jobs.length,1);
  await assert.rejects(collectDiscoveryFeedJobs({...SOURCE,feed:{url:'https://evil.example/feed'}},{fetchFn:()=>{throw Error('must not fetch');}}),/configured public HTTPS/);
});
test("blocked, malformed or oversized feeds report failure instead of a healthy empty snapshot", async () => {
  assert.throws(()=>parse('<html>Access denied</html>'),/not an RSS/);
  await assert.rejects(collectDiscoveryFeedJobs(SOURCE,{fetchFn:async()=>({ok:false,status:403})}),/HTTP 403/);
  await assert.rejects(collectDiscoveryFeedJobs(SOURCE,{fetchFn:async()=>({ok:true,text:async()=>'x'.repeat(2000001)})}),/size limit/);
});
