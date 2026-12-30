import React from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getPropertyBySlug } from "@/lib/data-service";
import { requireAdmin } from "@/lib/auth";
import { LandScrollTour } from "@/components/tours/LandScrollTour";
import { ApartmentFloorToRoomScrollTour } from "@/components/tours/ApartmentFloorToRoomScrollTour";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const property = await getPropertyBySlug(slug, {
    includeDrafts: Boolean(await requireAdmin()),
  });
  if (!property) return { title: "Interactive Tour Not Found" };
  return {
    title: `Interactive Tour · ${property.title}`,
    description: property.tagline,
  };
}

export default async function PropertyInteractiveTourPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const isAdmin = Boolean(await requireAdmin());

  const property = await getPropertyBySlug(slug, { includeDrafts: isAdmin });
  if (!property) notFound();

  if (!property.interactiveTourEnabled) {
    redirect(`/properties/${property.slug}`);
  }

  if (property.type === "land") {
    return (
      <LandScrollTour
        propertySlug={property.slug}
        propertyTitle={property.title}
        scrollVideoUrl={
          property.landScrollVideoUrl || property.interactiveTourUrl
        }
        overheadImageUrl={
          property.landOverheadImageUrl || property.baseMapUrl
        }
        plots={property.landPlots}
      />
    );
  }

  return (
    <ApartmentFloorToRoomScrollTour
      propertySlug={property.slug}
      propertyTitle={property.title}
      cutawayImageUrl={
        property.apartmentCutawayImageUrl ||
        property.exteriorImageUrl ||
        "/demo/apartment-cutaway.jpg"
      }
      fallbackVideoUrl={property.interactiveTourUrl}
      floors={property.floors}
    />
  );
}
