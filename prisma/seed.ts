import bcrypt from "bcryptjs";
import { PrismaClient, Prisma } from "@prisma/client";
import {
  MEDIA_PATHS,
  INITIAL_PROPERTIES,
  INITIAL_SETTINGS,
  DEFAULT_CONTACT_PAGE_CONTENT,
} from "../src/lib/seed-data";

const prisma = new PrismaClient();

/**
 * Verified static demo media committed inside public/demo/:
 * - /demo/apartment-cutaway.jpg
 * - /demo/apartment-floorplan.jpg
 * - /demo/aurelia-brochure.pdf
 * - /demo/aurelia-crest-exterior.jpg
 * - /demo/aurelia-showcase.mp4
 * - /demo/hero-apartment.jpg
 * - /demo/land-masterplan.jpg
 * - /demo/plot-ground.jpg
 * - /demo/room-balcony.jpg
 * - /demo/room-bedroom.jpg
 * - /demo/room-kitchen.jpg
 * - /demo/room-living.jpg
 * - /demo/sky-pool-lounge.jpg
 */
const DEMO_PATHS = MEDIA_PATHS;

async function main() {
  const adminEmail = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_BOOTSTRAP_PASSWORD;

  if (!adminEmail || !adminPassword) {
    throw new Error(
      "ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD must be configured before seeding."
    );
  }

  const passwordHash = await bcrypt.hash(adminPassword, 12);

  // 1. Upsert Bootstrap Admin User (RBAC: admin)
  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      passwordHash,
      role: "admin",
    },
    create: {
      email: adminEmail,
      name: "Executive Administrator",
      passwordHash,
      role: "admin",
    },
  });
  console.log(`Upserted admin user: ${adminUser.email}`);

  // 2. Initialize / sync SiteSettings with /demo/<filename> banner assets (no fake customer testimonials)
  await prisma.siteSettings.upsert({
    where: { id: "default" },
    update: {
      heroBannerMediaUrl: DEMO_PATHS.heroApartment,
      heroBannerMobileUrl: DEMO_PATHS.crestExterior,
      contactPageContent: {
        ...DEFAULT_CONTACT_PAGE_CONTENT,
        heroBannerImageUrl: DEMO_PATHS.heroApartment,
      } as unknown as Prisma.InputJsonValue,
    },
    create: {
      id: "default",
      companyName: INITIAL_SETTINGS.companyName,
      tagline: INITIAL_SETTINGS.tagline,
      phone: INITIAL_SETTINGS.phone,
      whatsapp: INITIAL_SETTINGS.whatsapp,
      supportEmail: INITIAL_SETTINGS.supportEmail,
      salesHotline: INITIAL_SETTINGS.salesHotline,
      officeAddress: INITIAL_SETTINGS.officeAddress,
      workingHours: INITIAL_SETTINGS.workingHours,
      socialLinksJson:
        INITIAL_SETTINGS.socialLinksJson as unknown as Prisma.InputJsonValue,
      bannerEnabled: INITIAL_SETTINGS.bannerEnabled,
      bannerText: INITIAL_SETTINGS.bannerText,
      bannerLink: INITIAL_SETTINGS.bannerLink,
      heroBannerEnabled: INITIAL_SETTINGS.heroBannerEnabled,
      heroBannerMediaUrl: DEMO_PATHS.heroApartment,
      heroBannerMobileUrl: DEMO_PATHS.crestExterior,
      heroBannerTitle: INITIAL_SETTINGS.heroBannerTitle,
      heroBannerSubtitle: INITIAL_SETTINGS.heroBannerSubtitle,
      heroBannerCtaText: INITIAL_SETTINGS.heroBannerCtaText,
      heroBannerCtaLink: INITIAL_SETTINGS.heroBannerCtaLink,
      statProjects: INITIAL_SETTINGS.statProjects,
      statPlotsSold: INITIAL_SETTINGS.statPlotsSold,
      statHappyClients: INITIAL_SETTINGS.statHappyClients,
      contactPageContent: {
        ...DEFAULT_CONTACT_PAGE_CONTENT,
        heroBannerImageUrl: DEMO_PATHS.heroApartment,
      } as unknown as Prisma.InputJsonValue,
    },
  });
  console.log("Initialized SiteSettings (id: default) with /demo/ assets");

  // 3. Seed or refresh portfolio demo properties referencing /demo/<filename> paths
  const seededAt = Date.now();
  for (const [index, prop] of INITIAL_PROPERTIES.entries()) {
    const existing = await prisma.property.findUnique({
      where: { slug: prop.slug },
    });

    if (existing) {
      await prisma.property.update({
        where: { id: existing.id },
        data: {
          baseMapUrl: prop.baseMapUrl,
          heroMediaUrl: prop.heroMediaUrl,
          exteriorImageUrl: prop.exteriorImageUrl,
          apartmentCutawayImageUrl: prop.apartmentCutawayImageUrl,
          landScrollVideoUrl: prop.landScrollVideoUrl ?? null,
          landOverheadImageUrl: prop.landOverheadImageUrl,
          landGalleryImages:
            prop.landGalleryImages as unknown as Prisma.InputJsonValue,
          brochureUrl: prop.brochureUrl ?? DEMO_PATHS.brochurePdf,
          interactiveTourUrl: prop.interactiveTourUrl ?? DEMO_PATHS.showcaseVideo,
        },
      });
      continue;
    }

    await prisma.property.create({
      data: {
        id: prop.id,
        type: prop.type,
        title: prop.title,
        slug: prop.slug,
        tagline: prop.tagline,
        location: prop.location,
        city: prop.city,
        price: prop.price,
        pricePerSqFt: prop.pricePerSqFt,
        dimensions: prop.dimensions,
        areaSqFt: prop.areaSqFt,
        bhk: prop.bhk ?? null,
        facing: prop.facing,
        reraNumber: prop.reraNumber ?? null,
        possession: prop.possession ?? null,
        description: prop.description,
        baseMapUrl: prop.baseMapUrl,
        heroMediaUrl: prop.heroMediaUrl,
        exteriorImageUrl: prop.exteriorImageUrl,
        apartmentCutawayImageUrl: prop.apartmentCutawayImageUrl,
        landScrollVideoUrl: prop.landScrollVideoUrl ?? null,
        landOverheadImageUrl: prop.landOverheadImageUrl,
        landGalleryImages:
          prop.landGalleryImages as unknown as Prisma.InputJsonValue,
        heroVideoUrl: prop.heroVideoUrl ?? null,
        brochureUrl: prop.brochureUrl ?? DEMO_PATHS.brochurePdf,
        interactiveTourEnabled: prop.interactiveTourEnabled,
        interactiveTourType: prop.interactiveTourType,
        interactiveTourUrl: prop.interactiveTourUrl ?? DEMO_PATHS.showcaseVideo,
        isPublished: prop.isPublished,
        status: prop.status,
        featured: prop.featured,
        // Listings show newest first, so stagger the dates to keep this order.
        createdAt: new Date(seededAt - index * 1000),
        amenities: prop.amenities as unknown as Prisma.InputJsonValue,
        landmarks: prop.landmarks as unknown as Prisma.InputJsonValue,
        landPlots: {
          create: prop.landPlots.map((lp) => ({
            id: lp.id,
            plotNumber: lp.plotNumber,
            label: lp.label,
            dimensions: lp.dimensions,
            areaSqFt: lp.areaSqFt,
            pricePerSqFt: lp.pricePerSqFt,
            totalPrice: lp.totalPrice,
            facing: lp.facing,
            status: lp.status,
            targetImageUrl: lp.targetImageUrl,
            xPercent: lp.xPercent,
            yPercent: lp.yPercent,
            widthPercent: lp.widthPercent,
            heightPercent: lp.heightPercent,
            scrollTourMediaUrl: lp.scrollTourMediaUrl,
            scrollTourVideoUrl: lp.scrollTourVideoUrl ?? DEMO_PATHS.showcaseVideo,
            description: lp.description,
          })),
        },
      },
    });

    for (const fl of prop.floors) {
      await prisma.apartmentFloor.create({
        data: {
          id: fl.id,
          propertyId: prop.id,
          floorNumber: fl.floorNumber,
          label: fl.label,
          floorBandCoordsJson:
            fl.floorBandCoordsJson as unknown as Prisma.InputJsonValue,
          exteriorBandCoordsJson:
            fl.exteriorBandCoordsJson as unknown as Prisma.InputJsonValue,
          floorPlanImageUrl: fl.floorPlanImageUrl,
          status: fl.status,
          rooms: {
            create: fl.rooms.map((rm) => ({
              id: rm.id,
              propertyId: prop.id,
              unitNumber: rm.unitNumber,
              roomName: rm.roomName,
              dimensions: rm.dimensions,
              areaSqFt: rm.areaSqFt,
              price: rm.price,
              facing: rm.facing,
              status: rm.status,
              xPercent: rm.xPercent,
              yPercent: rm.yPercent,
              widthPercent: rm.widthPercent,
              heightPercent: rm.heightPercent,
              roomHotspotCoordsJson:
                rm.roomHotspotCoordsJson as unknown as Prisma.InputJsonValue,
              scrollTourMediaUrl: rm.scrollTourMediaUrl,
              roomScrollVideoUrl: rm.roomScrollVideoUrl ?? DEMO_PATHS.showcaseVideo,
              scrollTourVideoUrl: rm.scrollTourVideoUrl ?? DEMO_PATHS.showcaseVideo,
              externalTourUrl: rm.externalTourUrl ?? null,
              description: rm.description,
            })),
          },
        },
      });
    }
  }
  console.log(`Synced ${INITIAL_PROPERTIES.length} portfolio demo properties (/demo/*).`);
}

main()
  .catch((err) => {
    console.error("Prisma seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
