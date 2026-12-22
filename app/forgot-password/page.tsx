import type { Metadata } from "next";
import { AuthCard } from "@/app/components/auth-card";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "Reset your password · Job Application Tracker" };

export default function ForgotPasswordPage() {
  return (
    <AuthCard title="Reset your password" description="Enter the email you signed up with and we'll send you a link to choose a new password.">
      <ForgotPasswordForm />
    </AuthCard>
  );
}
