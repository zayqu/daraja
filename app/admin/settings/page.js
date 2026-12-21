import Link from "next/link";
import { PageHeader, Panel } from "@/components/dashboard/DashboardUi";
import SettingField from "@/components/admin/SettingField";
import { requireAdminPage } from "@/lib/admin-guard";
import { SITE_SETTINGS } from "@/lib/features";
import prisma from "@/lib/prisma";
import audienceModule from "@/lib/whatsapp-channel-audience.cjs";

const { verifiedPublicAudience } = audienceModule;

export const dynamic = "force-dynamic";

const GROUPS = [
  { title: "Features", keys: ["feature.employerPortal", "feature.candidateCareer"] },
  { title: "Candidate extras (Apply with Daraja CV)", keys: ["candidate.paidExtras", "candidate.tailorPrice", "candidate.coverLetterPrice"] },
  { title: "Paid job promotion", keys: ["promo.price", "promo.days", "promo.whatsapp", "promo.lipaNamba", "promo.lipaName"] },
  { title: "WhatsApp Channel audience", keys: ["channel.followers"] },
  { title: "Email", keys: ["email.accountFrom"] },
  {
    title: "Review rules for scraped vacancies",
    note: "Built-in protections (fee scams, mis-read titles, messaging-only applications) always apply; these add to them.",
    keys: ["review.blockPhrases", "review.holdPhrases"],
  },
];

export default async function AdminSettingsPage() {
  await requireAdminPage("/admin/settings");
  const rows = await prisma.siteSetting.findMany();
  const saved = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  const audience = verifiedPublicAudience(saved["channel.publicAudience"]);
  const lastAttempt = saved["channel.publicAudience"]?.lastAttemptAt;

  return (
    <>
      <PageHeader
        title="Settings"
        description="Switch site features on and off and set review rules. Changes apply within a minute. Passwords and API keys stay on the server and are never shown here."
      />
      <Panel title="Advertising">
        <p style={{ margin: 0 }}>
          Ad networks, ad codes and where ads appear are managed on the <Link href="/admin/ads">Ads page</Link>.
        </p>
      </Panel>
      {GROUPS.map((group) => (
        <Panel key={group.title} title={group.title}>
          {group.note ? <p style={{ marginTop: 0 }}>{group.note}</p> : null}
          {group.title === "WhatsApp Channel audience" ? (
            <div style={{ marginBottom: "1rem" }}>
              <strong>Public Channel count: {audience ? `${audience.label} followers` : "Not verified"}</strong>
              <p style={{ marginTop: "0.35rem" }}>
                {audience
                  ? `Rounded public count. Last verified: ${new Date(audience.verifiedAt).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam" })} EAT.`
                  : "Automatic source unavailable or older than seven days. The manual setting below remains available."}
                {lastAttempt ? ` Last sync attempt: ${new Date(lastAttempt).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam" })} EAT.` : ""}
              </p>
            </div>
          ) : null}
          {group.keys.map((key) => {
            const definition = SITE_SETTINGS[key];
            const isDefault = !Object.hasOwn(saved, key);
            return (
              <SettingField
                key={key}
                setting={{
                  key,
                  label: definition.label,
                  help: definition.help,
                  type: definition.type,
                  value: isDefault ? definition.env() : saved[key],
                  isDefault,
                }}
              />
            );
          })}
        </Panel>
      ))}
    </>
  );
}
