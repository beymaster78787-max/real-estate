import React from "react";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import {
  listProperties,
  listInquiries,
  getSiteSettings,
} from "@/lib/data-service";
import { hasPostgresConfigured } from "@/lib/prisma";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";

export const dynamic = "force-dynamic";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const session = await requireAdmin();
  if (!session) {
    redirect("/admin/login");
  }

  const sp = await searchParams;
  const [properties, inquiries, settings] = await Promise.all([
    listProperties({ includeDrafts: true }),
    listInquiries(),
    getSiteSettings(),
  ]);

  return (
    <AdminDashboardClient
      adminUser={session}
      initialProperties={properties}
      initialInquiries={inquiries}
      initialSettings={settings}
      postgresConfigured={hasPostgresConfigured()}
      initialTab={sp.tab}
    />
  );
}
