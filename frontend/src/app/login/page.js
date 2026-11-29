import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import AuthPanel from "./AuthPanel";
import LoginSidePanel from "./LoginSidePanel";

export const metadata = { title: "Sign in or register" };

export default function LoginPage() {
  return (
    <main className="flex min-h-screen">
      <LoginSidePanel />

      <div className="relative flex min-h-screen flex-1 flex-col items-center bg-farm-cream px-6 pb-24 pt-20 lg:ml-[50%]">
        <Link href="/" className="absolute left-6 top-6 flex items-center gap-2 text-sm text-olive-400/60 transition-colors hover:text-olive-400">
          <ArrowLeft size={16} /> Back to Home
        </Link>

        <div className="mb-8 lg:hidden">
          <Image src="/logo.png" alt="FairFarm" width={80} height={80} className="mx-auto" />
        </div>

        <div className="my-auto flex w-full justify-center"><Suspense fallback={<div className="h-[520px] w-full max-w-md animate-pulse rounded-xl bg-farm-sand" />}>
          <AuthPanel />
        </Suspense></div>
      </div>
    </main>
  );
}
