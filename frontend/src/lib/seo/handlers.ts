import type { SeoConfig, SeoProduct } from "./contracts";
import { sitemapXml } from "./sitemap";
import { robotsTxt } from "./robots";

/** Dependency-injected handlers; server.ts supplies the public loader/policy. */
export function createSeoHandlers(dependencies: {
  getConfig: () => SeoConfig;
  getProducts: () => Promise<readonly SeoProduct[]>;
}) {
  return {
    async sitemap(): Promise<Response> {
      const config = dependencies.getConfig();
      const products =
        config.indexingEnabled && config.siteUrl
          ? await dependencies.getProducts()
          : [];
      return new Response(sitemapXml(config, products), {
        headers: {
          "Content-Type": "application/xml; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    },
    robots(): Response {
      return new Response(robotsTxt(dependencies.getConfig()), {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    },
  };
}
