"use client";

import { useEffect, useState } from "react";

type Health = { status: string };

export default function Home() {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<Health>;
      })
      .then(setHealth)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8">
      <h1 className="text-2xl font-semibold">Financial Management System</h1>
      <p>
        Backend:{" "}
        {error ? (
          <span className="text-red-600">error ({error})</span>
        ) : health ? (
          <span className="text-green-600">{health.status}</span>
        ) : (
          <span className="text-zinc-500">checking...</span>
        )}
      </p>
    </main>
  );
}
