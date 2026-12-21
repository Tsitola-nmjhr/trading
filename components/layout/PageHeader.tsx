import { BarChart3 } from "lucide-react";
import { ExportButton } from "@/components/layout/ExportButton";
import type { TradeFeedItem } from "@/lib/supabase/types";

export function PageHeader({
  title,
  subtitle,
  trades,
  children,
  showExport = true,
}: {
  title: string;
  subtitle?: string;
  trades: TradeFeedItem[];
  children?: React.ReactNode;
  showExport?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-5 sm:px-6">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2563eb]/10 text-[#2563eb]">
          <BarChart3 size={20} />
        </span>
        <div>
          <h1 className="text-xl font-semibold text-heading">{title}</h1>
          {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {showExport && <ExportButton trades={trades} />}
      </div>
    </div>
  );
}
