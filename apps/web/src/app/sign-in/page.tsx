import type { Metadata } from "next";
import { AuthPage } from "@/components/auth/auth-page";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your Internium account.",
};

export default function SignInPage() {
  return (
    <AuthPage>
      <GoogleSignInButton />
    </AuthPage>
  );
}
