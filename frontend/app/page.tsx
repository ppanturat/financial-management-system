"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AuthError, useAuth } from "@/components/auth-provider";

// The refresh cookie is only visible to /api/auth, so this redirect runs in the browser.
export default function Home() {
  const { status, error, retry } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "authenticated") router.replace("/dashboard");
    else if (status === "unauthenticated") router.replace("/login");
  }, [status, router]);

  if (status === "error") return <AuthError error={error} onRetry={retry} />;
  return (
    <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted">
      Loading...
    </div>
  );
}
