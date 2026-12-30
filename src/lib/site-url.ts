/** Public address of the site, without a trailing slash. */
export function getSiteUrl(): string {
  const url =
    process.env.SITE_URL?.trim() ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    "http://localhost:3000";
  return (/^https?:\/\//.test(url) ? url : `https://${url}`).replace(/\/+$/, "");
}
