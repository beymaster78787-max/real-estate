import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPropertyBySlug, getSiteSettings } from "@/lib/data-service";
import { requireAdmin } from "@/lib/auth";
import { CustomPropertyPageClient } from "@/components/pages/CustomPropertyPageClient";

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
  if (!property) {
    return { title: "Property Not Found" };
  }
  return {
    title: `${property.title} · ${property.location}, ${property.city}`,
    description: property.tagline || property.description.slice(0, 155),
  };
}

export default async function CustomPropertyPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ plot?: string; floor?: string; room?: string }>;
}) {
  const [{ slug }, sp, adminSession, settings] = await Promise.all([
    params,
    searchParams,
    requireAdmin(),
    getSiteSettings(),
  ]);
  const isAdmin = Boolean(adminSession);

  const property = await getPropertyBySlug(slug, { includeDrafts: isAdmin });
  if (!property) notFound();

  return (
    <CustomPropertyPageClient
      property={property}
      whatsappNumber={settings.whatsapp}
      companyName={settings.companyName}
      initialPlotParam={sp.plot}
      initialFloorParam={sp.floor}
      initialRoomParam={sp.room}
    />
  );
}
