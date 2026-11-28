import { AuthPage } from "@/components/auth/auth-page";
import { SignupBirthDate } from "@/components/auth/signup-birth-date";

export default function SignupCompletePage() {
  return (
    <AuthPage>
      <SignupBirthDate />
    </AuthPage>
  );
}
