import type { Metadata } from "next";
import { AuthPage } from "@/components/auth/auth-page";
import { SignupWithProfile } from "@/components/auth/signup-with-profile";

export const metadata: Metadata = {
  title: "Sign Up",
  description: "Create your Internium account.",
};

export default function SignUpPage() {
  return (
    <AuthPage>
      <SignupWithProfile />
    </AuthPage>
  );
}
