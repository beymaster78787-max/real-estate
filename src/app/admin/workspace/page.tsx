import React from "react";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { listProperties, getSiteSettings } from "@/lib/data-service";
import { HotspotWorkspaceClient } from "@/components/admin/HotspotWorkspaceClient";

export const dynamic = "force-dynamic";

export default async function AdminWorkspacePage({
  searchParams,
}: {
  searchParams: Promise<{ propertyId?: string }>;
}) {
  const session = await requireAdmin();
  if (!session) {
    redirect("/admin/login");
  }

  const sp = await searchParams;
  const [properties, settings] = await Promise.all([
    listProperties({ includeDrafts: true }),
    getSiteSettings(),
  ]);

  return (
    <HotspotWorkspaceClient
      initialProperties={properties}
      companyName={settings.companyName}
      initialPropertyId={sp.propertyId}
    />
  );
}
