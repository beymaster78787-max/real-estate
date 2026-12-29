import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";

export default async function AdminPropertiesRedirectPage() {
  const session = await requireAdmin();
  if (!session) redirect("/admin/login");
  redirect("/admin?tab=PROPERTIES");
}
