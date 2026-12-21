import Link from "next/link";
import type { Member } from "@/lib/stats";

export function TraderFilter({
  members,
  selected,
  basePath,
}: {
  members: Member[];
  selected?: string;
  basePath: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Link
        href={basePath}
        className={`rounded-full px-3 py-1 text-xs font-medium transition ${
          !selected
            ? "bg-indigo-500 text-white"
            : "border border-slate-700 bg-slate-900 text-slate-300 hover:text-white"
        }`}
      >
        Tous ({members.length})
      </Link>
      {members.map((member) => {
        const active = selected === member.user_id;
        return (
          <Link
            key={member.user_id}
            href={`${basePath}?trader=${member.user_id}`}
            className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs transition ${
              active
                ? "bg-slate-700 text-white ring-1 ring-slate-500"
                : "text-slate-300 hover:bg-slate-900"
            }`}
          >
            <span
              className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-slate-950"
              style={{ backgroundColor: member.accent_color }}
            >
              {member.display_name.slice(0, 1).toUpperCase()}
            </span>
            {member.display_name}
          </Link>
        );
      })}
    </div>
  );
}
