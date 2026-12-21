import { PageHeader, Panel } from "@/components/dashboard/DashboardUi";
import { AdCard, AddAdForm, AdsMasterSwitch, AdsTxtForm, VerificationForm } from "@/components/admin/AdsManager";
import ads from "@/components/admin/ads.module.css";
import styles from "@/components/dashboard/dashboard.module.css";
import { requireAdminPage } from "@/lib/admin-guard";
import adsManager from "@/lib/ads-manager";
import prisma from "@/lib/prisma";

const { FORMATS, PLACEMENTS, PROVIDERS, normalizeConfig } = adsManager;

export const dynamic = "force-dynamic";

// How each network's ads work, in plain words (official instructions).
const GUIDE = [
  ["Monetag", "Use the floating ads (In-Page Push, Vignette). Pop-unders, on-click ads, push notifications and MultiTag are not allowed on Daraja."],
  ["Adsterra", "Use Banner, Native Banner or Social Bar. Popunders are not allowed."],
  ["Picture ads", "No code needed: a picture and a link, for businesses that pay you directly."],
];

export default async function AdminAdsPage() {
  await requireAdminPage("/admin/ads");
  const row = await prisma.siteSetting.findUnique({ where: { key: "ads.manager" } });
  const config = normalizeConfig(row?.value);
  const liveCount = config.units.filter((unit) => unit.enabled).length;
  const formats = Object.fromEntries(Object.entries(FORMATS).map(([key, entry]) => [key, { provider: entry.provider, plain: entry.plain, placements: entry.placements }]));
  const placements = Object.fromEntries(Object.entries(PLACEMENTS).map(([key, entry]) => [key, { label: entry.label, help: entry.help }]));
  const networks = Object.fromEntries(Object.entries(PROVIDERS).map(([key, entry]) => [key, key === "direct" ? "Picture ad" : entry.label]));
  const where = (unit) => (unit.placement === "site" ? `${PLACEMENTS.site.label}${unit.pages === "jobs" ? ", job pages only" : ""}` : PLACEMENTS[unit.placement].label);

  return (
    <>
      <PageHeader title="Ads" description="Add an ad, choose where it shows, switch it on. Changes show on the site within a minute." />

      <Panel>
        <AdsMasterSwitch enabled={config.enabled} liveCount={liveCount} total={config.units.length} />
      </Panel>

      <Panel title={`Your ads (${config.units.length})`}>
        {config.units.length ? (
          <div className={ads.cards}>
            {config.units.map((unit) => (
              <AdCard
                key={unit.id}
                unit={{ id: unit.id, name: unit.name, enabled: unit.enabled }}
                description={`${networks[unit.provider]}: ${FORMATS[unit.format].plain}`}
                where={where(unit)}
                siteOn={config.enabled}
              />
            ))}
          </div>
        ) : (
          <p className={ads.empty}>No ads yet. Add one below; it stays switched off until you turn it on.</p>
        )}
      </Panel>

      <Panel title="Add an ad">
        <AddAdForm formats={formats} placements={placements} networks={networks} />
      </Panel>

      <Panel>
        <details className={ads.advanced}>
          <summary>Advanced: only if your ad network asks</summary>
          <div className={ads.advancedBody}>
            <section>
              <h3>Which ads are allowed</h3>
              <ul className={styles.detailList}>
                {GUIDE.map(([name, text]) => <li key={name}><strong>{name}.</strong> {text}</li>)}
              </ul>
            </section>
            <section>
              <h3>Confirm your site with Monetag</h3>
              <VerificationForm verification={config.verification} />
            </section>
            <section>
              <h3>ads.txt</h3>
              <AdsTxtForm lines={config.adsTxt} />
            </section>
          </div>
        </details>
      </Panel>
    </>
  );
}
