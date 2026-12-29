# Aurelia Estates — Real Estate Portfolio Web Application

Modern real estate storefront, interactive tour experience, and portfolio CMS for selling **Apartments** and **Land / Villa Plots**, built with **Next.js (App Router) + TypeScript + Tailwind CSS + Prisma + PostgreSQL**.

## Architecture Highlights

- **Customer Storefront (`/`)**:
  - Admin-controlled hero banner (desktop/mobile images or looping `.mp4`/`.webm`), quick filter & search bar, and featured `PropertyCard` items with two distinct actions: **Interactive Tour** (`/properties/[slug]/tour`) and **View Custom Page** (`/properties/[slug]`).
- **Interactive Tours (`/properties/[slug]/tour`)**:
  - **Land Scroll Tour (`LandScrollTour.tsx`)**: Scrubs `<video muted playsInline preload="metadata" />` on scroll, then reveals the high-altitude overhead layout image with status-colored clickable plot boxes (`available` = green, `reserved` = yellow, `sold` = red) linking directly to `/properties/[slug]?plot=...`.
  - **Apartment Cutaway → Floor → Room Scroll Tour**: Interactive cutaway facade floor bands → detailed floor plan room hotspots → scroll-scrubbed room video transitioning to `/properties/[slug]?floor=...&room=...`.
- **Contact & Live Help Desk (`/contact`)**:
  - API-key-free **Leaflet + OpenStreetMap** office map, dynamic `https://wa.me/` WhatsApp links, phone/email/working-hours directory from `SiteSettings`, FAQ knowledge base, and PostgreSQL-persisted inquiry form.
- **Admin Dashboard & Visual Workspace (`/admin` & `/admin/workspace`)**:
  - Protected by `requireAdmin()` RBAC (`robots: { index: false, follow: false }`, returning `401` on unauthorized API calls).
  - Property Manager (CRUD, PDF brochures, tour toggles, Draft/Published state, one-click status updates).
  - Visual drag-and-resize workspace (`/admin/workspace`) for percentage-based land plot boxes, exterior floor bands, and room hotspots saved to PostgreSQL.
  - Protected `/api/admin/inquiries` Help Desk inbox (status filters + internal notes) and full Contact & Help Desk settings editor.
- **Storage, Auth & Security**:
  - `src/lib/storage.ts`: MIME + magic-byte + file-size validation, UUID renaming, `@aws-sdk/client-s3` (`PutObjectCommand`) uploads to Cloudflare R2 / S3 in production, and `public/uploads/...` fallback in local development only.
  - `src/lib/auth.ts`: `bcryptjs` password hashing, `jose` HS256 JWT sessions, `setSessionCookie` (`httpOnly`, `secure` in production, `sameSite: "strict"`), and `requireAdmin()`.
  - Strict `zod` validation on all API inputs, sliding-window rate limiting + Cloudflare Turnstile hooks on login/inquiry routes, optional Resend email notifications, and HTTP security headers (`Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).

---

## Quick Start

```bash
cp .env.example .env
npm install
```

1. Configure `DATABASE_URL`, `JWT_SECRET`, `ADMIN_BOOTSTRAP_EMAIL`, and `ADMIN_BOOTSTRAP_PASSWORD` in `.env` (plus `S3_*` variables for production R2/S3 uploads).
2. Push the Prisma schema and seed the admin account and initial `SiteSettings`:
   ```bash
   npm run db:push
   npm run db:seed
   ```
3. Start development or build for production:
   ```bash
   npm run dev
   # or
   npm run build
   ```
