import { AuthenticateWithRedirectCallback } from "@clerk/nextjs";
import { AuthPage } from "@/components/auth/auth-page";

export default function SsoCallbackPage() {
  return (
    <AuthPage>
      <AuthenticateWithRedirectCallback signUpForceRedirectUrl="/sign-up/complete" />
    </AuthPage>
  );
}
