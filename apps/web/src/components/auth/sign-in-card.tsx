import { Card } from "@internium/ui/components/card";
import Image from "next/image";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { SignInShowcase } from "@/components/auth/sign-in-showcase";

export function SignInCard() {
  return (
    <Card className="grid w-full max-w-4xl gap-0 rounded-2xl p-2 py-2 shadow-xl shadow-black/5 md:min-h-[540px] md:grid-cols-2 motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-[0.98] motion-safe:duration-300">
      <div className="flex flex-col justify-between gap-12 p-6 md:p-10">
        <Image
          src="/logo.png"
          alt="Internium"
          width={32}
          height={32}
          className="size-8"
        />
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-2">
            <h1 className="font-semibold text-3xl tracking-tight">
              Sign in to Internium
            </h1>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Your internship, school and workplace in one place. Use the Google
              account your school gave you.
            </p>
          </div>
          <GoogleSignInButton />
        </div>
        <p className="text-muted-foreground text-xs leading-relaxed">
          New here? Continuing with Google creates your account.
        </p>
      </div>
      <SignInShowcase />
    </Card>
  );
}
