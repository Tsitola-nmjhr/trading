"use client";

import { useRouter } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { PERIODS } from "@/lib/periods";

export function PeriodSelect({
  value,
  extraParams,
}: {
  value: string;
  extraParams?: Record<string, string | undefined>;
}) {
  const router = useRouter();

  return (
    <label className="pill relative flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium text-heading">
      <CalendarDays size={14} />
      <select
        value={value}
        aria-label="Période"
        onChange={(event) => {
          const params = new URLSearchParams();
          for (const [key, val] of Object.entries(extraParams ?? {})) {
            if (val) params.set(key, val);
          }
          params.set("periode", event.target.value);
          router.push(`/?${params.toString()}`);
        }}
        className="cursor-pointer appearance-none bg-transparent pr-4 text-xs font-medium outline-none"
      >
        {PERIODS.map((period) => (
          <option key={period.value} value={period.value}>
            {period.label}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-2.5 text-[10px]">▾</span>
    </label>
  );
}
