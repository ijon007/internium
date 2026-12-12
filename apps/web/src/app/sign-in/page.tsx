import type { Metadata } from "next";
import { AuthPage } from "@/components/auth/auth-page";
import { SignInCard } from "@/components/auth/sign-in-card";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your Internium account.",
};

export default function SignInPage() {
  return (
    <AuthPage>
      <SignInCard />
    </AuthPage>
  );
}
