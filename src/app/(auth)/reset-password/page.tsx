import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DOOR_PAGE } from "@/components/auth/door-styles";
import { NewPasswordForm } from "@/components/auth/new-password-form";
import { PageShell } from "@/components/shell";
import { getUser } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage() {
  if (!(await getUser())) redirect("/login?problem=link");
  return (
    <PageShell className={DOOR_PAGE}>
      <NewPasswordForm />
    </PageShell>
  );
}
