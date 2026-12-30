import crypto from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import {
  INITIAL_PROPERTIES,
  INITIAL_INQUIRIES,
  INITIAL_SETTINGS,
  DEFAULT_CONTACT_PAGE_CONTENT,
  getInitialAdmin,
  AdminAccountRecord,
  buildDefaultApartmentFloors,
  buildDefaultLandPlots,
  buildDefaultLandGallery,
  buildDefaultApartmentHotspots,
  buildDefaultLandHotspots,
} from "./seed-data";
import {
  PropertyDTO,
  HotspotDTO,
  ApartmentFloorDTO,
  UnitRoomDTO,
  LandPlotItemDTO,
  LandGalleryImageDTO,
  LandmarkDTO,
  SocialLinksDTO,
  InquiryDTO,
  SiteSettingsDTO,
  ContactPageContentDTO,
  AvailabilityStatus,
  InquiryStatus,
  InteractiveTourType,
  FloorBandCoordsDTO,
  RoomHotspotCoordsDTO,
} from "./types";
import { slugify } from "./format";
import { assertMemorySavingAllowed, handleWriteError } from "./save-errors";

interface MemoryStore {
  properties: PropertyDTO[];
  inquiries: InquiryDTO[];
  settings: SiteSettingsDTO;
  admins: AdminAccountRecord[];
}

function getMemoryStore(): MemoryStore {
  const g = globalThis as unknown as { __aureliaPrismaFallbackStore?: MemoryStore };
  if (!g.__aureliaPrismaFallbackStore) {
    const admin = getInitialAdmin();
    g.__aureliaPrismaFallbackStore = {
      properties: structuredClone(INITIAL_PROPERTIES),
      inquiries: structuredClone(INITIAL_INQUIRIES),
      settings: structuredClone(INITIAL_SETTINGS),
      admins: admin ? [admin] : [],
    };
  }
  return g.__aureliaPrismaFallbackStore;
}

type PrismaPropertyWithRelations = Prisma.PropertyGetPayload<{
  include: {
    floors: {
      include: {
        rooms: true;
      };
    };
    landPlots: true;
  };
}>;

function toDemoUrl(url: string): string;
function toDemoUrl(url: string | null | undefined): string | null;
function toDemoUrl(url: string | null | undefined): string | null {
  if (!url) return url === undefined ? null : url;
  return url.startsWith("/media/") ? url.replace(/^\/media\//, "/demo/") : url;
}

function mapPrismaPropertyToDTO(p: PrismaPropertyWithRelations): PropertyDTO {
  const pFloors: ApartmentFloorDTO[] = p.floors.map((f) => {
    const band = (f.floorBandCoordsJson ||
      f.exteriorBandCoordsJson || {
        topPercent: 20,
        heightPercent: 14,
        leftPercent: 10,
        widthPercent: 80,
      }) as unknown as FloorBandCoordsDTO;

    const rooms: UnitRoomDTO[] = f.rooms.map((rm) => {
      const coords = (rm.roomHotspotCoordsJson || {
        xPercent: rm.xPercent,
        yPercent: rm.yPercent,
        widthPercent: rm.widthPercent,
        heightPercent: rm.heightPercent,
      }) as unknown as RoomHotspotCoordsDTO;

      const vid = rm.roomScrollVideoUrl ?? rm.scrollTourVideoUrl ?? null;

      return {
        id: rm.id,
        floorId: rm.floorId,
        propertyId: rm.propertyId,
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
        roomHotspotCoordsJson: coords,
        scrollTourMediaUrl: toDemoUrl(rm.scrollTourMediaUrl),
        roomScrollVideoUrl: toDemoUrl(vid),
        scrollTourVideoUrl: toDemoUrl(vid),
        externalTourUrl: rm.externalTourUrl,
        description: rm.description,
      };
    });

    return {
      id: f.id,
      propertyId: f.propertyId,
      floorNumber: f.floorNumber,
      label: f.label,
      floorBandCoordsJson: band,
      exteriorBandCoordsJson: band,
      floorPlanImageUrl: toDemoUrl(f.floorPlanImageUrl),
      status: f.status,
      rooms,
    };
  });

  const overheadImg = toDemoUrl(p.landOverheadImageUrl || p.baseMapUrl);
  const pPlots: LandPlotItemDTO[] = p.landPlots.map((lp) => ({
    id: lp.id,
    propertyId: lp.propertyId,
    plotNumber: lp.plotNumber,
    label: lp.label,
    dimensions: lp.dimensions,
    areaSqFt: lp.areaSqFt,
    pricePerSqFt: lp.pricePerSqFt,
    totalPrice: lp.totalPrice,
    facing: lp.facing,
    status: lp.status,
    targetImageUrl: toDemoUrl(lp.targetImageUrl || overheadImg),
    xPercent: lp.xPercent,
    yPercent: lp.yPercent,
    widthPercent: lp.widthPercent,
    heightPercent: lp.heightPercent,
    scrollTourMediaUrl: toDemoUrl(lp.scrollTourMediaUrl),
    scrollTourVideoUrl: toDemoUrl(lp.scrollTourVideoUrl),
    description: lp.description,
  }));

  const rawGallery = Array.isArray(p.landGalleryImages)
    ? (p.landGalleryImages as unknown as LandGalleryImageDTO[]).map((img) => ({
        ...img,
        url: toDemoUrl(img.url),
      }))
    : [];
  const effectiveLandGallery: LandGalleryImageDTO[] =
    p.type === "land" && rawGallery.length === 0
      ? [
          {
            id: `${p.id}-img-overhead`,
            url: overheadImg,
            caption: "Master Land Layout — Click Any Plot on Picture",
          },
        ]
      : rawGallery;

  const derivedHotspots: HotspotDTO[] =
    p.type === "land"
      ? pPlots.map((pl) => ({
          id: `hs-${pl.id}`,
          propertyId: p.id,
          targetType: "plot",
          label: pl.label,
          floorOrPlotNum: pl.plotNumber,
          dimensions: pl.dimensions,
          areaSqFt: pl.areaSqFt,
          price: pl.totalPrice,
          facing: pl.facing,
          status: pl.status,
          xPercent: pl.xPercent,
          yPercent: pl.yPercent,
          widthPercent: pl.widthPercent,
          heightPercent: pl.heightPercent,
          imageUrl: pl.scrollTourMediaUrl,
          videoUrl: pl.scrollTourVideoUrl ?? null,
          description: pl.description,
        }))
      : (pFloors[0]?.rooms ?? []).map((rm) => ({
          id: `hs-${rm.id}`,
          propertyId: p.id,
          targetType: "room",
          label: rm.roomName,
          floorOrPlotNum: rm.unitNumber,
          dimensions: rm.dimensions,
          areaSqFt: rm.areaSqFt,
          price: rm.price,
          facing: rm.facing,
          status: rm.status,
          xPercent: rm.xPercent,
          yPercent: rm.yPercent,
          widthPercent: rm.widthPercent,
          heightPercent: rm.heightPercent,
          imageUrl: rm.scrollTourMediaUrl,
          videoUrl: rm.roomScrollVideoUrl ?? null,
          description: rm.description,
        }));

  return {
    id: p.id,
    type: p.type,
    title: p.title,
    slug: p.slug,
    tagline: p.tagline,
    location: p.location,
    city: p.city,
    price: p.price,
    pricePerSqFt: p.pricePerSqFt,
    dimensions: p.dimensions,
    areaSqFt: p.areaSqFt,
    bhk: p.bhk,
    facing: p.facing,
    reraNumber: p.reraNumber,
    possession: p.possession,
    description: p.description,
    baseMapUrl: toDemoUrl(p.baseMapUrl),
    heroMediaUrl: toDemoUrl(p.heroMediaUrl),
    exteriorImageUrl: toDemoUrl(
      p.apartmentCutawayImageUrl || p.exteriorImageUrl || p.heroMediaUrl
    ),
    apartmentCutawayImageUrl: toDemoUrl(
      p.apartmentCutawayImageUrl || p.exteriorImageUrl || p.heroMediaUrl
    ),
    landScrollVideoUrl: toDemoUrl(p.landScrollVideoUrl),
    landOverheadImageUrl: overheadImg,
    landGalleryImages: effectiveLandGallery,
    heroVideoUrl: toDemoUrl(p.heroVideoUrl),
    brochureUrl: toDemoUrl(p.brochureUrl),
    interactiveTourEnabled: p.interactiveTourEnabled,
    interactiveTourType: p.interactiveTourType,
    interactiveTourUrl: toDemoUrl(p.interactiveTourUrl),
    isPublished: p.isPublished,
    status: p.status,
    featured: p.featured,
    amenities: Array.isArray(p.amenities)
      ? (p.amenities as unknown as string[])
      : [],
    landmarks: Array.isArray(p.landmarks)
      ? (p.landmarks as unknown as LandmarkDTO[])
      : [],
    floors: pFloors,
    landPlots: pPlots,
    hotspots: derivedHotspots,
    mediaAssets: p.brochureUrl
      ? [
          {
            id: `brochure-${p.id}`,
            propertyId: p.id,
            assetType: "brochure",
            fileUrl: toDemoUrl(p.brochureUrl) || "/demo/aurelia-brochure.pdf",
            mimeType: "application/pdf",
            createdAt: p.createdAt.toISOString(),
          },
        ]
      : [],
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

async function hydratePropertiesFromPrisma(): Promise<PropertyDTO[] | null> {
  if (!prisma) return null;
  try {
    const rows = await prisma.property.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        floors: {
          orderBy: { floorNumber: "desc" },
          include: {
            rooms: {
              orderBy: [{ unitNumber: "asc" }, { roomName: "asc" }],
            },
          },
        },
        landPlots: {
          orderBy: { plotNumber: "asc" },
        },
      },
    });
    return rows.map(mapPrismaPropertyToDTO);
  } catch {
    return null;
  }
}

export async function listProperties(options?: {
  includeDrafts?: boolean;
}): Promise<PropertyDTO[]> {
  const pgData = await hydratePropertiesFromPrisma();
  const source =
    pgData && pgData.length > 0 ? pgData : getMemoryStore().properties;
  if (options?.includeDrafts) return source;
  return source.filter((p) => p.isPublished);
}

export async function getPropertyBySlug(
  slug: string,
  options?: { includeDrafts?: boolean }
): Promise<PropertyDTO | null> {
  const all = await listProperties({
    includeDrafts: options?.includeDrafts ?? false,
  });
  return all.find((p) => p.slug === slug || p.id === slug) ?? null;
}

export async function createProperty(input: {
  type: "apartment" | "land";
  title: string;
  slug?: string;
  tagline: string;
  location: string;
  city: string;
  price: number;
  pricePerSqFt: number;
  dimensions: string;
  areaSqFt: number;
  bhk?: number | null;
  facing: string;
  reraNumber?: string | null;
  possession?: string | null;
  description: string;
  baseMapUrl: string;
  heroMediaUrl: string;
  exteriorImageUrl?: string;
  apartmentCutawayImageUrl?: string;
  landScrollVideoUrl?: string | null;
  landOverheadImageUrl?: string;
  landGalleryImages?: LandGalleryImageDTO[];
  heroVideoUrl?: string | null;
  brochureUrl?: string | null;
  interactiveTourEnabled?: boolean;
  interactiveTourType?: InteractiveTourType;
  interactiveTourUrl?: string | null;
  isPublished?: boolean;
  status: AvailabilityStatus;
  featured: boolean;
  amenities: string[];
}): Promise<PropertyDTO> {
  const id = `prop-${crypto.randomUUID().slice(0, 8)}`;
  const customSlug = input.slug ? slugify(input.slug) : "";
  const baseSlug = customSlug || slugify(input.title) || id;
  const slug = customSlug || `${baseSlug}-${id.slice(-4)}`;
  const now = new Date().toISOString();

  const tourType: InteractiveTourType =
    input.interactiveTourType ??
    (input.type === "land"
      ? "scroll_plot_selection"
      : "floor_to_room_3d_scroll");

  const rate =
    input.pricePerSqFt ||
    Math.round(input.price / Math.max(input.areaSqFt, 1));
  const prefix = input.title.slice(0, 1).toUpperCase() || "P";

  const generatedFloors =
    input.type === "apartment"
      ? buildDefaultApartmentFloors(id, input.price)
      : [];
  const generatedPlots =
    input.type === "land" ? buildDefaultLandPlots(id, rate, prefix) : [];
  const generatedHotspots =
    input.type === "apartment"
      ? buildDefaultApartmentHotspots(id, input.price)
      : buildDefaultLandHotspots(id, rate, prefix);

  const cutawayUrl =
    input.apartmentCutawayImageUrl ||
    input.exteriorImageUrl ||
    "/demo/apartment-cutaway.jpg";
  const overheadUrl =
    input.landOverheadImageUrl ||
    input.baseMapUrl ||
    "/demo/land-masterplan.jpg";
  const galleryImages: LandGalleryImageDTO[] =
    input.type === "land"
      ? input.landGalleryImages && input.landGalleryImages.length > 0
        ? input.landGalleryImages
        : [
            {
              id: `${id}-img-overhead`,
              url: overheadUrl,
              caption: "Master Land Layout — Select Any Plot on Image",
            },
            ...buildDefaultLandGallery(id).filter((g) => g.url !== overheadUrl),
          ]
      : [];

  const newProp: PropertyDTO = {
    id,
    type: input.type,
    title: input.title,
    slug,
    tagline: input.tagline,
    location: input.location,
    city: input.city,
    price: input.price,
    pricePerSqFt: rate,
    dimensions: input.dimensions,
    areaSqFt: input.areaSqFt,
    bhk: input.bhk ?? null,
    facing: input.facing,
    reraNumber: input.reraNumber ?? null,
    possession: input.possession ?? "Ready Soon",
    description: input.description,
    baseMapUrl: input.type === "land" ? overheadUrl : input.baseMapUrl,
    heroMediaUrl: input.heroMediaUrl,
    exteriorImageUrl: cutawayUrl,
    apartmentCutawayImageUrl: cutawayUrl,
    landScrollVideoUrl:
      input.landScrollVideoUrl ??
      (input.type === "land" ? "/demo/aurelia-showcase.mp4" : null),
    landOverheadImageUrl: overheadUrl,
    landGalleryImages: galleryImages,
    heroVideoUrl: input.heroVideoUrl ?? null,
    brochureUrl: input.brochureUrl ?? null,
    interactiveTourEnabled: input.interactiveTourEnabled ?? true,
    interactiveTourType: tourType,
    interactiveTourUrl: input.interactiveTourUrl ?? null,
    isPublished: input.isPublished ?? true,
    status: input.status,
    featured: input.featured,
    amenities: input.amenities,
    landmarks: [
      { label: "Expressway Access", distance: "1.8 km", category: "road" },
      { label: "International School", distance: "2.5 km", category: "school" },
      {
        label: "Multispeciality Hospital",
        distance: "3.4 km",
        category: "hospital",
      },
    ],
    floors: generatedFloors,
    landPlots: generatedPlots,
    hotspots: generatedHotspots,
    mediaAssets: [],
    createdAt: now,
    updatedAt: now,
  };

  if (prisma) {
    try {
      await prisma.$transaction(async (tx) => {
        await tx.property.create({
          data: {
            id: newProp.id,
            type: newProp.type,
            title: newProp.title,
            slug: newProp.slug,
            tagline: newProp.tagline,
            location: newProp.location,
            city: newProp.city,
            price: newProp.price,
            pricePerSqFt: newProp.pricePerSqFt,
            dimensions: newProp.dimensions,
            areaSqFt: newProp.areaSqFt,
            bhk: newProp.bhk,
            facing: newProp.facing,
            reraNumber: newProp.reraNumber,
            possession: newProp.possession,
            description: newProp.description,
            baseMapUrl: newProp.baseMapUrl,
            heroMediaUrl: newProp.heroMediaUrl,
            exteriorImageUrl: newProp.exteriorImageUrl,
            apartmentCutawayImageUrl: newProp.apartmentCutawayImageUrl,
            landScrollVideoUrl: newProp.landScrollVideoUrl,
            landOverheadImageUrl: newProp.landOverheadImageUrl,
            landGalleryImages:
              newProp.landGalleryImages as unknown as Prisma.InputJsonValue,
            heroVideoUrl: newProp.heroVideoUrl,
            brochureUrl: newProp.brochureUrl,
            interactiveTourEnabled: newProp.interactiveTourEnabled,
            interactiveTourType: newProp.interactiveTourType,
            interactiveTourUrl: newProp.interactiveTourUrl,
            isPublished: newProp.isPublished,
            status: newProp.status,
            featured: newProp.featured,
            amenities: newProp.amenities as unknown as Prisma.InputJsonValue,
            landmarks: newProp.landmarks as unknown as Prisma.InputJsonValue,
            landPlots: {
              create: generatedPlots.map((lp) => ({
                id: lp.id,
                plotNumber: lp.plotNumber,
                label: lp.label,
                dimensions: lp.dimensions,
                areaSqFt: lp.areaSqFt,
                pricePerSqFt: lp.pricePerSqFt,
                totalPrice: lp.totalPrice,
                facing: lp.facing,
                status: lp.status,
                targetImageUrl: lp.targetImageUrl || overheadUrl,
                xPercent: lp.xPercent,
                yPercent: lp.yPercent,
                widthPercent: lp.widthPercent,
                heightPercent: lp.heightPercent,
                scrollTourMediaUrl: lp.scrollTourMediaUrl,
                scrollTourVideoUrl: lp.scrollTourVideoUrl ?? null,
                description: lp.description,
              })),
            },
          },
        });

        for (const fl of generatedFloors) {
          await tx.apartmentFloor.create({
            data: {
              id: fl.id,
              propertyId: newProp.id,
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
                  propertyId: newProp.id,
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
                  roomScrollVideoUrl: rm.roomScrollVideoUrl ?? null,
                  scrollTourVideoUrl: rm.scrollTourVideoUrl ?? null,
                  externalTourUrl: rm.externalTourUrl ?? null,
                  description: rm.description,
                })),
              },
            },
          });
        }
      });
      return newProp;
    } catch (err) {
      handleWriteError(err);
    }
  } else {
    assertMemorySavingAllowed();
  }

  getMemoryStore().properties.unshift(newProp);
  return newProp;
}

export async function updatePropertyFields(
  id: string,
  patch: Partial<{
    status: AvailabilityStatus;
    slug: string;
    baseMapUrl: string;
    heroMediaUrl: string;
    exteriorImageUrl: string;
    apartmentCutawayImageUrl: string;
    landScrollVideoUrl: string | null;
    landOverheadImageUrl: string;
    landGalleryImages: LandGalleryImageDTO[];
    heroVideoUrl: string | null;
    brochureUrl: string | null;
    interactiveTourEnabled: boolean;
    interactiveTourType: InteractiveTourType;
    interactiveTourUrl: string | null;
    isPublished: boolean;
    featured: boolean;
    title: string;
    tagline: string;
    location: string;
    city: string;
    price: number;
    pricePerSqFt: number;
    areaSqFt: number;
    bhk: number | null;
    dimensions: string;
    facing: string;
    reraNumber: string | null;
    possession: string | null;
    description: string;
    amenities: string[];
  }>
): Promise<boolean> {
  const normalizedPatch = {
    ...patch,
    ...(patch.slug ? { slug: slugify(patch.slug) } : {}),
    ...(patch.apartmentCutawayImageUrl
      ? { exteriorImageUrl: patch.apartmentCutawayImageUrl }
      : {}),
    ...(patch.landOverheadImageUrl
      ? { baseMapUrl: patch.landOverheadImageUrl }
      : {}),
  };

  if (prisma) {
    try {
      const { landGalleryImages, amenities, ...scalarPatch } = normalizedPatch;
      await prisma.property.update({
        where: { id },
        data: {
          ...scalarPatch,
          ...(landGalleryImages !== undefined
            ? {
                landGalleryImages:
                  landGalleryImages as unknown as Prisma.InputJsonValue,
              }
            : {}),
          ...(amenities !== undefined
            ? { amenities: amenities as unknown as Prisma.InputJsonValue }
            : {}),
        },
      });
    } catch (err) {
      handleWriteError(err);
    }
  } else {
    assertMemorySavingAllowed();
  }

  const mem = getMemoryStore();
  const target = mem.properties.find((p) => p.id === id);
  if (target) {
    Object.assign(target, normalizedPatch, {
      updatedAt: new Date().toISOString(),
    });
  }
  return true;
}

export async function deleteProperty(id: string): Promise<boolean> {
  if (prisma) {
    try {
      await prisma.property.delete({ where: { id } });
      return true;
    } catch (err) {
      handleWriteError(err);
    }
  } else {
    assertMemorySavingAllowed();
  }
  const mem = getMemoryStore();
  const prev = mem.properties.length;
  mem.properties = mem.properties.filter((p) => p.id !== id);
  return mem.properties.length < prev;
}

// --- Apartment Floors CRUD ---
export async function createApartmentFloor(input: {
  propertyId: string;
  floorNumber: number;
  label: string;
  floorBandCoordsJson?: FloorBandCoordsDTO;
  exteriorBandCoordsJson: FloorBandCoordsDTO;
  floorPlanImageUrl: string;
  status: AvailabilityStatus;
}): Promise<ApartmentFloorDTO> {
  const band = input.floorBandCoordsJson || input.exteriorBandCoordsJson;
  const created: ApartmentFloorDTO = {
    id: `fl-${crypto.randomUUID().slice(0, 8)}`,
    propertyId: input.propertyId,
    floorNumber: input.floorNumber,
    label: input.label,
    floorBandCoordsJson: band,
    exteriorBandCoordsJson: band,
    floorPlanImageUrl: input.floorPlanImageUrl,
    status: input.status,
    rooms: [],
  };

  if (prisma) {
    try {
      await prisma.apartmentFloor.create({
        data: {
          id: created.id,
          propertyId: created.propertyId,
          floorNumber: created.floorNumber,
          label: created.label,
          floorBandCoordsJson: band as unknown as Prisma.InputJsonValue,
          exteriorBandCoordsJson: band as unknown as Prisma.InputJsonValue,
          floorPlanImageUrl: created.floorPlanImageUrl,
          status: created.status,
        },
      });
      return created;
    } catch (err) {
      handleWriteError(err);
    }
  } else {
    assertMemorySavingAllowed();
  }

  const prop = getMemoryStore().properties.find(
    (p) => p.id === input.propertyId
  );
  if (prop) prop.floors.unshift(created);
  return created;
}

export async function updateApartmentFloor(
  id: string,
  patch: Partial<Omit<ApartmentFloorDTO, "id" | "propertyId" | "rooms">>
): Promise<boolean> {
  const band = patch.floorBandCoordsJson || patch.exteriorBandCoordsJson;
  const syncedPatch = {
    ...patch,
    ...(band
      ? { floorBandCoordsJson: band, exteriorBandCoordsJson: band }
      : {}),
  };

  if (prisma) {
    try {
      const { floorBandCoordsJson, exteriorBandCoordsJson, ...rest } =
        syncedPatch;
      await prisma.apartmentFloor.update({
        where: { id },
        data: {
          ...rest,
          ...(floorBandCoordsJson
            ? {
                floorBandCoordsJson:
                  floorBandCoordsJson as unknown as Prisma.InputJsonValue,
              }
            : {}),
          ...(exteriorBandCoordsJson
            ? {
                exteriorBandCoordsJson:
                  exteriorBandCoordsJson as unknown as Prisma.InputJsonValue,
              }
            : {}),
        },
      });
    } catch (err) {
      handleWriteError(err);
    }
  } else {
    assertMemorySavingAllowed();
  }

  for (const p of getMemoryStore().properties) {
    const fl = p.floors.find((f) => f.id === id);
    if (fl) {
      Object.assign(fl, syncedPatch);
      return true;
    }
  }
  return true;
}

export async function deleteApartmentFloor(id: string): Promise<boolean> {
  if (prisma) {
    try {
      await prisma.apartmentFloor.delete({ where: { id } });
    } catch (err) {
      handleWriteError(err);
    }
  } else {
    assertMemorySavingAllowed();
  }
  for (const p of getMemoryStore().properties) {
    p.floors = p.floors.filter((f) => f.id !== id);
  }
  return true;
}

// --- Apartment Rooms CRUD ---
export async function createUnitRoom(input: {
  floorId: string;
  propertyId: string;
  unitNumber: string;
  roomName: string;
  dimensions: string;
  areaSqFt: number;
  price: number;
  facing: string;
  status: AvailabilityStatus;
  xPercent: number;
  yPercent: number;
  widthPercent: number;
  heightPercent: number;
  roomHotspotCoordsJson?: RoomHotspotCoordsDTO;
  scrollTourMediaUrl: string;
  roomScrollVideoUrl?: string | null;
  scrollTourVideoUrl?: string | null;
  externalTourUrl?: string | null;
  description: string;
}): Promise<UnitRoomDTO> {
  const coords = input.roomHotspotCoordsJson || {
    xPercent: input.xPercent,
    yPercent: input.yPercent,
    widthPercent: input.widthPercent,
    heightPercent: input.heightPercent,
  };
  const vid = input.roomScrollVideoUrl ?? input.scrollTourVideoUrl ?? null;

  const created: UnitRoomDTO = {
    id: `rm-${crypto.randomUUID().slice(0, 8)}`,
    floorId: input.floorId,
    propertyId: input.propertyId,
    unitNumber: input.unitNumber,
    roomName: input.roomName,
    dimensions: input.dimensions,
    areaSqFt: input.areaSqFt,
    price: input.price,
    facing: input.facing,
    status: input.status,
    xPercent: coords.xPercent,
    yPercent: coords.yPercent,
    widthPercent: coords.widthPercent,
    heightPercent: coords.heightPercent,
    roomHotspotCoordsJson: coords,
    scrollTourMediaUrl: input.scrollTourMediaUrl,
    roomScrollVideoUrl: vid,
    scrollTourVideoUrl: vid,
    externalTourUrl: input.externalTourUrl ?? null,
    description: input.description,
  };

  if (prisma) {
    try {
      await prisma.apartmentRoom.create({
        data: {
          id: created.id,
          floorId: created.floorId,
          propertyId: created.propertyId,
          unitNumber: created.unitNumber,
          roomName: created.roomName,
          dimensions: created.dimensions,
          areaSqFt: created.areaSqFt,
          price: created.price,
          facing: created.facing,
          status: created.status,
          xPercent: created.xPercent,
          yPercent: created.yPercent,
          widthPercent: created.widthPercent,
          heightPercent: created.heightPercent,
          roomHotspotCoordsJson: coords as unknown as Prisma.InputJsonValue,
          scrollTourMediaUrl: created.scrollTourMediaUrl,
          roomScrollVideoUrl: vid,
          scrollTourVideoUrl: vid,
          externalTourUrl: created.externalTourUrl ?? null,
          description: created.description,
        },
      });
      return created;
    } catch (err) {
      handleWriteError(err);
    }
  } else {
    assertMemorySavingAllowed();
  }

  for (const p of getMemoryStore().properties) {
    const fl = p.floors.find((f) => f.id === input.floorId);
    if (fl) fl.rooms.push(created);
  }
  return created;
}

export async function updateUnitRoom(
  id: string,
  patch: Partial<
    Omit<UnitRoomDTO, "id" | "floorId" | "propertyId"> & {
      targetImageUrl?: string;
    }
  >
): Promise<boolean> {
  const { targetImageUrl: _unusedTarget, ...cleanPatch } = patch;
  void _unusedTarget;

  const nextCoords: RoomHotspotCoordsDTO | undefined =
    cleanPatch.roomHotspotCoordsJson ||
    (cleanPatch.xPercent !== undefined ||
    cleanPatch.yPercent !== undefined ||
    cleanPatch.widthPercent !== undefined ||
    cleanPatch.heightPercent !== undefined
      ? {
          xPercent: cleanPatch.xPercent ?? 50,
          yPercent: cleanPatch.yPercent ?? 50,
          widthPercent: cleanPatch.widthPercent ?? 14,
          heightPercent: cleanPatch.heightPercent ?? 14,
        }
      : undefined);

  const syncedVideo =
    cleanPatch.roomScrollVideoUrl !== undefined
      ? cleanPatch.roomScrollVideoUrl
      : cleanPatch.scrollTourVideoUrl;

  if (prisma) {
    try {
      const {
        roomHotspotCoordsJson: _rc,
        roomScrollVideoUrl: _rv,
        scrollTourVideoUrl: _sv,
        ...scalarRoomPatch
      } = cleanPatch;
      void _rc;
      void _rv;
      void _sv;

      await prisma.apartmentRoom.update({
        where: { id },
        data: {
          ...scalarRoomPatch,
          ...(nextCoords
            ? {
                roomHotspotCoordsJson:
                  nextCoords as unknown as Prisma.InputJsonValue,
              }
            : {}),
          ...(syncedVideo !== undefined
            ? {
                roomScrollVideoUrl: syncedVideo,
                scrollTourVideoUrl: syncedVideo,
              }
            : {}),
        },
      });
    } catch (err) {
      handleWriteError(err);
    }
  } else {
    assertMemorySavingAllowed();
  }

  for (const p of getMemoryStore().properties) {
    for (const fl of p.floors) {
      const rm = fl.rooms.find((r) => r.id === id);
      if (rm) {
        Object.assign(rm, cleanPatch, {
          ...(nextCoords ? { roomHotspotCoordsJson: nextCoords } : {}),
          ...(syncedVideo !== undefined
            ? {
                roomScrollVideoUrl: syncedVideo,
                scrollTourVideoUrl: syncedVideo,
              }
            : {}),
        });
        return true;
      }
    }
  }
  return true;
}

export async function deleteUnitRoom(id: string): Promise<boolean> {
  if (prisma) {
    try {
      await prisma.apartmentRoom.delete({ where: { id } });
    } catch (err) {
      handleWriteError(err);
    }
  } else {
    assertMemorySavingAllowed();
  }
  for (const p of getMemoryStore().properties) {
    for (const fl of p.floors) {
      fl.rooms = fl.rooms.filter((r) => r.id !== id);
    }
  }
  return true;
}

// --- Land Plots CRUD ---
export async function createLandPlot(
  input: Omit<LandPlotItemDTO, "id" | "targetImageUrl"> & {
    targetImageUrl?: string;
  }
): Promise<LandPlotItemDTO> {
  const created: LandPlotItemDTO = {
    id: `lp-${crypto.randomUUID().slice(0, 8)}`,
    ...input,
    targetImageUrl: input.targetImageUrl || "/demo/land-masterplan.jpg",
  };

  if (prisma) {
    try {
      await prisma.landPlot.create({
        data: {
          id: created.id,
          propertyId: created.propertyId,
          plotNumber: created.plotNumber,
          label: created.label,
          dimensions: created.dimensions,
          areaSqFt: created.areaSqFt,
          pricePerSqFt: created.pricePerSqFt,
          totalPrice: created.totalPrice,
          facing: created.facing,
          status: created.status,
          targetImageUrl: created.targetImageUrl,
          xPercent: created.xPercent,
          yPercent: created.yPercent,
          widthPercent: created.widthPercent,
          heightPercent: created.heightPercent,
          scrollTourMediaUrl: created.scrollTourMediaUrl,
          scrollTourVideoUrl: created.scrollTourVideoUrl ?? null,
          description: created.description,
        },
      });
      return created;
    } catch (err) {
      handleWriteError(err);
    }
  } else {
    assertMemorySavingAllowed();
  }

  const prop = getMemoryStore().properties.find(
    (p) => p.id === input.propertyId
  );
  if (prop) prop.landPlots.push(created);
  return created;
}

export async function updateLandPlot(
  id: string,
  patch: Partial<Omit<LandPlotItemDTO, "id" | "propertyId">>
): Promise<boolean> {
  if (prisma) {
    try {
      await prisma.landPlot.update({
        where: { id },
        data: patch,
      });
    } catch (err) {
      handleWriteError(err);
    }
  } else {
    assertMemorySavingAllowed();
  }
  for (const p of getMemoryStore().properties) {
    const lp = p.landPlots.find((pl) => pl.id === id);
    if (lp) {
      Object.assign(lp, patch);
      return true;
    }
  }
  return true;
}

export async function deleteLandPlot(id: string): Promise<boolean> {
  if (prisma) {
    try {
      await prisma.landPlot.delete({ where: { id } });
    } catch (err) {
      handleWriteError(err);
    }
  } else {
    assertMemorySavingAllowed();
  }
  for (const p of getMemoryStore().properties) {
    p.landPlots = p.landPlots.filter((pl) => pl.id !== id);
  }
  return true;
}

// --- Legacy Hotspots Compatibility ---
export async function createHotspot(
  input: Omit<HotspotDTO, "id"> & { targetImageUrl?: string }
): Promise<HotspotDTO> {
  assertMemorySavingAllowed();
  const { targetImageUrl: _unused, ...rest } = input;
  void _unused;
  const created: HotspotDTO = {
    id: `hs-${crypto.randomUUID().slice(0, 8)}`,
    ...rest,
  };
  const prop = getMemoryStore().properties.find(
    (p) => p.id === input.propertyId
  );
  if (prop) prop.hotspots.push(created);
  return created;
}

export async function updateHotspot(
  id: string,
  patch: Partial<
    Omit<HotspotDTO, "id" | "propertyId" | "targetType"> & {
      targetImageUrl?: string;
    }
  >
): Promise<boolean> {
  assertMemorySavingAllowed();
  const { targetImageUrl: _unused, ...rest } = patch;
  void _unused;
  for (const p of getMemoryStore().properties) {
    const hs = p.hotspots.find((h) => h.id === id);
    if (hs) {
      Object.assign(hs, rest);
      return true;
    }
  }
  return true;
}

export async function deleteHotspot(id: string): Promise<boolean> {
  assertMemorySavingAllowed();
  for (const p of getMemoryStore().properties) {
    p.hotspots = p.hotspots.filter((h) => h.id !== id);
  }
  return true;
}

// --- Inquiries ---
export async function listInquiries(filters?: {
  status?: string | null;
  q?: string | null;
}): Promise<InquiryDTO[]> {
  let items: InquiryDTO[] | null = null;

  if (prisma) {
    try {
      const statusFilter =
        filters?.status &&
        filters.status !== "all" &&
        (["new", "in_progress", "follow_up", "resolved"] as const).includes(
          filters.status as InquiryStatus
        )
          ? (filters.status as InquiryStatus)
          : undefined;

      const rows = await prisma.inquiry.findMany({
        where: statusFilter ? { status: statusFilter } : undefined,
        orderBy: { createdAt: "desc" },
      });

      items = rows.map((r) => ({
        id: r.id,
        name: r.name,
        phone: r.phone,
        email: r.email,
        interestType: r.interestType,
        propertyId: r.propertyId,
        propertyTitle: r.propertyTitle,
        selectedRef: r.selectedRef,
        message: r.message,
        status: r.status,
        adminNotes: r.adminNotes,
        createdAt: r.createdAt.toISOString(),
      }));
    } catch {
      items = null;
    }
  }

  const base = items ?? getMemoryStore().inquiries;
  return base.filter((inq) => {
    if (
      filters?.status &&
      filters.status !== "all" &&
      inq.status !== filters.status
    ) {
      return false;
    }
    if (filters?.q?.trim()) {
      const q = filters.q.trim().toLowerCase();
      const hay = `${inq.name} ${inq.email} ${inq.phone} ${
        inq.propertyTitle || ""
      } ${inq.selectedRef || ""} ${inq.message}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export async function createInquiry(input: {
  name: string;
  phone: string;
  email: string;
  interestType: string;
  propertyId?: string | null;
  propertyTitle?: string | null;
  selectedRef?: string | null;
  message: string;
}): Promise<InquiryDTO> {
  const now = new Date();
  const record: InquiryDTO = {
    id: `inq-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name,
    phone: input.phone,
    email: input.email,
    interestType: input.interestType,
    propertyId: input.propertyId ?? null,
    propertyTitle: input.propertyTitle ?? null,
    selectedRef: input.selectedRef ?? null,
    message: input.message,
    status: "new",
    adminNotes: "",
    createdAt: now.toISOString(),
  };

  if (prisma) {
    try {
      const validProperty =
        record.propertyId
          ? await prisma.property.findUnique({
              where: { id: record.propertyId },
              select: { id: true },
            })
          : null;

      const created = await prisma.inquiry.create({
        data: {
          id: record.id,
          name: record.name,
          phone: record.phone,
          email: record.email,
          interestType: record.interestType,
          propertyId: validProperty ? record.propertyId : null,
          propertyTitle: record.propertyTitle,
          selectedRef: record.selectedRef,
          message: record.message,
          status: "new",
          adminNotes: "",
        },
      });
      return {
        ...record,
        propertyId: created.propertyId,
        createdAt: created.createdAt.toISOString(),
      };
    } catch (err) {
      handleWriteError(err);
    }
  }

  assertMemorySavingAllowed();

  getMemoryStore().inquiries.unshift(record);
  return record;
}

export async function updateInquiry(
  id: string,
  payload: { status: InquiryStatus; adminNotes?: string | null }
): Promise<InquiryDTO | null> {
  if (prisma) {
    try {
      const updated = await prisma.inquiry.update({
        where: { id },
        data: {
          status: payload.status,
          adminNotes: payload.adminNotes ?? "",
        },
      });
      return {
        id: updated.id,
        name: updated.name,
        phone: updated.phone,
        email: updated.email,
        interestType: updated.interestType,
        propertyId: updated.propertyId,
        propertyTitle: updated.propertyTitle,
        selectedRef: updated.selectedRef,
        message: updated.message,
        status: updated.status,
        adminNotes: updated.adminNotes,
        createdAt: updated.createdAt.toISOString(),
      };
    } catch (err) {
      handleWriteError(err);
    }
  } else {
    assertMemorySavingAllowed();
  }

  const item = getMemoryStore().inquiries.find((i) => i.id === id);
  if (item) {
    item.status = payload.status;
    if (payload.adminNotes !== undefined) item.adminNotes = payload.adminNotes;
    return item;
  }
  return null;
}

export async function deleteInquiry(id: string): Promise<boolean> {
  if (prisma) {
    try {
      await prisma.inquiry.delete({ where: { id } });
      return true;
    } catch (err) {
      handleWriteError(err);
    }
  } else {
    assertMemorySavingAllowed();
  }
  const mem = getMemoryStore();
  const prev = mem.inquiries.length;
  mem.inquiries = mem.inquiries.filter((i) => i.id !== id);
  return mem.inquiries.length < prev;
}

// --- Site Settings & Hero Banner ---
/** `forUpdate` refuses to fall back to defaults, which would then overwrite the real settings. */
export async function getSiteSettings(
  options: { forUpdate?: boolean } = {}
): Promise<SiteSettingsDTO> {
  if (prisma) {
    try {
      const row = await prisma.siteSettings.findUnique({
        where: { id: "default" },
      });
      if (row) {
        return {
          id: row.id,
          companyName: row.companyName,
          tagline: row.tagline,
          phone: row.phone,
          whatsapp: row.whatsapp,
          supportEmail: row.supportEmail,
          salesHotline: row.salesHotline,
          officeAddress: row.officeAddress,
          workingHours: row.workingHours,
          socialLinksJson: (row.socialLinksJson ||
            INITIAL_SETTINGS.socialLinksJson) as unknown as SocialLinksDTO,
          bannerEnabled: row.bannerEnabled,
          bannerText: row.bannerText,
          bannerLink: row.bannerLink,
          heroBannerEnabled: row.heroBannerEnabled,
          heroBannerMediaUrl: toDemoUrl(row.heroBannerMediaUrl),
          heroBannerMobileUrl: toDemoUrl(row.heroBannerMobileUrl),
          heroBannerTitle: row.heroBannerTitle,
          heroBannerSubtitle: row.heroBannerSubtitle,
          heroBannerCtaText: row.heroBannerCtaText,
          heroBannerCtaLink: row.heroBannerCtaLink,
          statProjects: row.statProjects,
          statPlotsSold: row.statPlotsSold,
          statHappyClients: row.statHappyClients,
          contactPageContent: (() => {
            const merged = {
              ...DEFAULT_CONTACT_PAGE_CONTENT,
              ...((row.contactPageContent as Partial<ContactPageContentDTO>) ||
                {}),
            };
            return {
              ...merged,
              heroBannerImageUrl: toDemoUrl(merged.heroBannerImageUrl),
            };
          })(),
          updatedAt: row.updatedAt.toISOString(),
        };
      }
    } catch (err) {
      if (options.forUpdate) handleWriteError(err);
    }
  }
  const mem = getMemoryStore().settings;
  return {
    ...mem,
    contactPageContent: {
      ...DEFAULT_CONTACT_PAGE_CONTENT,
      ...(mem.contactPageContent || {}),
    },
  };
}

export async function updateSiteSettings(
  input: Omit<SiteSettingsDTO, "id" | "updatedAt" | "contactPageContent"> & {
    contactPageContent?: ContactPageContentDTO;
  }
): Promise<SiteSettingsDTO> {
  const existing = await getSiteSettings({ forUpdate: true });
  const mergedContact: ContactPageContentDTO = input.contactPageContent
    ? { ...DEFAULT_CONTACT_PAGE_CONTENT, ...input.contactPageContent }
    : existing.contactPageContent;

  const updated: SiteSettingsDTO = {
    id: "default",
    ...input,
    contactPageContent: mergedContact,
    updatedAt: new Date().toISOString(),
  };

  if (prisma) {
    try {
      const prismaPayload = {
        companyName: input.companyName,
        tagline: input.tagline,
        phone: input.phone,
        whatsapp: input.whatsapp,
        supportEmail: input.supportEmail,
        salesHotline: input.salesHotline,
        officeAddress: input.officeAddress,
        workingHours: input.workingHours,
        socialLinksJson:
          input.socialLinksJson as unknown as Prisma.InputJsonValue,
        bannerEnabled: input.bannerEnabled,
        bannerText: input.bannerText,
        bannerLink: input.bannerLink,
        heroBannerEnabled: input.heroBannerEnabled,
        heroBannerMediaUrl: input.heroBannerMediaUrl,
        heroBannerMobileUrl: input.heroBannerMobileUrl,
        heroBannerTitle: input.heroBannerTitle,
        heroBannerSubtitle: input.heroBannerSubtitle,
        heroBannerCtaText: input.heroBannerCtaText,
        heroBannerCtaLink: input.heroBannerCtaLink,
        statProjects: input.statProjects,
        statPlotsSold: input.statPlotsSold,
        statHappyClients: input.statHappyClients,
        contactPageContent: mergedContact as unknown as Prisma.InputJsonValue,
      };

      await prisma.siteSettings.upsert({
        where: { id: "default" },
        update: prismaPayload,
        create: {
          id: "default",
          ...prismaPayload,
        },
      });
    } catch (err) {
      handleWriteError(err);
    }
  } else {
    assertMemorySavingAllowed();
  }

  getMemoryStore().settings = updated;
  return updated;
}

export async function patchHeroBannerSettings(patch: {
  heroBannerEnabled: boolean;
  heroBannerMediaUrl: string;
  heroBannerMobileUrl: string;
  heroBannerTitle: string;
  heroBannerSubtitle: string;
  heroBannerCtaText: string;
  heroBannerCtaLink: string;
}): Promise<SiteSettingsDTO> {
  const current = await getSiteSettings({ forUpdate: true });
  return updateSiteSettings({
    companyName: current.companyName,
    tagline: current.tagline,
    phone: current.phone,
    whatsapp: current.whatsapp,
    supportEmail: current.supportEmail,
    salesHotline: current.salesHotline,
    officeAddress: current.officeAddress,
    workingHours: current.workingHours,
    socialLinksJson: current.socialLinksJson,
    bannerEnabled: current.bannerEnabled,
    bannerText: current.bannerText,
    bannerLink: current.bannerLink,
    statProjects: current.statProjects,
    statPlotsSold: current.statPlotsSold,
    statHappyClients: current.statHappyClients,
    contactPageContent: current.contactPageContent,
    ...patch,
  });
}

export async function findAdminByEmail(
  email: string
): Promise<AdminAccountRecord | null> {
  const normalized = email.trim().toLowerCase();
  if (prisma) {
    try {
      const user = await prisma.user.findUnique({
        where: { email: normalized },
      });
      if (user) {
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          passwordHash: user.passwordHash,
          role: user.role,
        };
      }
    } catch {
      // fallback
    }
  }
  return (
    getMemoryStore().admins.find((a) => a.email.toLowerCase() === normalized) ??
    null
  );
}
