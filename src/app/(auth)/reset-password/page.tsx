import type { Metadata } from "next";
import { DOOR_PAGE } from "@/components/auth/door-styles";
import { NewPasswordForm } from "@/components/auth/new-password-form";
import { PageShell } from "@/components/shell";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default function ResetPasswordPage() {
  return (
    <PageShell className={DOOR_PAGE} phoneFooter={false}>
      <NewPasswordForm />
    </PageShell>
  );
}
