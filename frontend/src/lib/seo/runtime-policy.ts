import { createSeoConfig } from "./config";

/** Launch is NOT approved. Environment flags alone cannot enable indexing/offers.
 * Change this policy only after the owner approves the domain and launch.
 * The explicit origin is useful for staging canonical/JSON-LD verification.
 */
export function runtimeSeoConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
) {
  return createSeoConfig({
    siteUrl: env.KENT_SITE_URL,
    locales: ["ar"],
    indexingEnabled: false,
    offersEnabled: false,
  });
}
