"use client";

import { HandleSSOCallback } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { AuthPage } from "@/components/auth/auth-page";

export default function SsoCallbackPage() {
  const router = useRouter();

  return (
    <AuthPage>
      <HandleSSOCallback
        navigateToApp={({ session, decorateUrl }) => {
          // ponytail: "new account" = created in the last 2 minutes; swap for a sign-up flag if this misfires.
          const createdAt = session?.user?.createdAt?.getTime() ?? 0;
          const isNew = Date.now() - createdAt < 2 * 60 * 1000;
          const url = decorateUrl(isNew ? "/sign-up/complete" : "/dashboard");
          if (url.startsWith("http")) window.location.href = url;
          else router.replace(url);
        }}
        navigateToSignIn={() => router.replace("/sign-in")}
        navigateToSignUp={() => router.replace("/sign-up")}
      />
    </AuthPage>
  );
}
