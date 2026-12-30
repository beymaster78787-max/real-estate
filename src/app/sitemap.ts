import type { MetadataRoute } from "next";
import { listProperties } from "@/lib/data-service";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = getSiteUrl();
  const properties = await listProperties();
  return [
    { url: base },
    { url: `${base}/listings` },
    { url: `${base}/contact` },
    ...properties.flatMap((p) => {
      const url = `${base}/properties/${p.slug}`;
      const lastModified = p.updatedAt;
      return [
        { url, lastModified },
        ...(p.interactiveTourEnabled ? [{ url: `${url}/tour`, lastModified }] : []),
      ];
    }),
  ];
}
