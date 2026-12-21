import { Badge, PageHeader, Panel } from "@/components/dashboard/DashboardUi";
import { AddAdForm, AdRowActions, AdsMasterSwitch, AdsTxtForm, VerificationForm } from "@/components/admin/AdsManager";
import styles from "@/components/dashboard/dashboard.module.css";
import { requireAdminPage } from "@/lib/admin-guard";
import adsManager from "@/lib/ads-manager";
import prisma from "@/lib/prisma";

const { FORMATS, PAGE_SCOPES, PLACEMENTS, PROVIDERS, normalizeConfig } = adsManager;

export const dynamic = "force-dynamic";

// How each network's ads are placed, from their official instructions.
const GUIDE = [
  ["Google AdSense", "Auto ads: one script; Google chooses where ads go (set it up in your AdSense account). Display ad unit: the same script plus an <ins class=\"adsbygoogle\"> block with your ca-pub- ID and a slot number; it shows where you place it. Google ads load only after a visitor accepts the privacy banner. No pop-ups, no ads that slide in, label only as \"Advertisements\"."],
  ["Monetag", "In-Page Push and Vignette: a script with a data-zone number; the ad places itself, so choose \"Whole site\". On-click (pop-under), push notifications and MultiTag are not allowed on Daraja."],
  ["Adsterra", "Banner: an atOptions block with a key and size, then an invoke.js script. Native Banner: an invoke.js script and a <div id=\"container-…\">. Both show inside an isolated box where you place them. Social Bar: one script that places itself (choose \"Whole site\"). Popunders are not allowed."],
  ["Direct advertisers and Daraja promotions", "An image with a link: no script at all. Good for local businesses that pay you directly."],
];

export default async function AdminAdsPage() {
  await requireAdminPage("/admin/ads");
  const row = await prisma.siteSetting.findUnique({ where: { key: "ads.manager" } });
  const config = normalizeConfig(row?.value);
  const liveCount = config.units.filter((unit) => unit.enabled).length;
  const formats = Object.fromEntries(Object.entries(FORMATS).map(([key, entry]) => [key, { label: entry.label, placements: entry.placements }]));
  const placements = Object.fromEntries(Object.entries(PLACEMENTS).map(([key, entry]) => [key, { label: entry.label, help: entry.help }]));

  return (
    <>
      <PageHeader
        title="Ads"
        description="Add ad codes from Google AdSense, Monetag, Adsterra or a direct advertiser, choose where each ad appears, and switch ads on or off. Changes apply within a minute."
      />

      <Panel title="Ads on the site">
        <AdsMasterSwitch enabled={config.enabled} liveCount={liveCount} />
      </Panel>

      <Panel title={`Your ads (${config.units.length})`} flush>
        {config.units.length ? (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr><th>Ad</th><th>Where it appears</th><th>Status</th><th aria-label="Actions" /></tr>
              </thead>
              <tbody>
                {config.units.map((unit) => (
                  <tr key={unit.id}>
                    <td data-label="Ad">
                      <span className={styles.primaryCell}>{unit.name}</span>
                      <span className={styles.subtle}>{FORMATS[unit.format].label}{unit.params.host ? ` · ${unit.params.host}` : ""}{unit.params.zone ? ` · zone ${unit.params.zone}` : ""}{unit.params.slot ? ` · slot ${unit.params.slot}` : ""}</span>
                    </td>
                    <td data-label="Where it appears">
                      {PLACEMENTS[unit.placement].label}
                      {unit.placement === "site" ? <span className={styles.subtle}>{PAGE_SCOPES[unit.pages]}</span> : null}
                    </td>
                    <td data-label="Status">
                      {unit.enabled && config.enabled ? <Badge tone="green">Showing</Badge> : unit.enabled ? <Badge tone="amber">On (all ads are off)</Badge> : <Badge tone="gray">Off</Badge>}
                      {PROVIDERS[unit.provider].consent ? <span className={styles.subtle}>After privacy consent</span> : null}
                    </td>
                    <td><AdRowActions unit={{ id: unit.id, name: unit.name, enabled: unit.enabled }} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={styles.empty}>No ads yet. Add one below; it stays off until you switch it on.</p>
        )}
      </Panel>

      <Panel title="Add an ad">
        <AddAdForm formats={formats} placements={placements} pageScopes={PAGE_SCOPES} />
      </Panel>

      <Panel title="How each network's ads are placed">
        <ul className={styles.detailList}>
          {GUIDE.map(([name, text]) => <li key={name}><strong>{name}.</strong> {text}</li>)}
        </ul>
      </Panel>

      <Panel title="Site verification">
        <VerificationForm verification={config.verification} />
      </Panel>

      <Panel title="ads.txt">
        <AdsTxtForm lines={config.adsTxt} />
      </Panel>
    </>
  );
}
