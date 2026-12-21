import { Suspense } from "react";
import { AppShell } from "@/components/layout/AppShell";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#060910] text-sm text-slate-400">
          Chargement du journal…
        </div>
      }
    >
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}