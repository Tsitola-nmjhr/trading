"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CalendarDays,
  ChevronDown,
  Clock,
  Download,
  FileText,
  Folder,
  Grid2X2,
  Link as LinkIcon,
  List,
  MoreVertical,
  Play,
  Plus,
  Video,
  X,
} from "lucide-react";
import {
  LOCAL_RESOURCES_KEY,
  ResourceUploadModal,
  subscribeLocalResources,
} from "./ResourceUploadModal";
import { ResourceViewer } from "./ResourceViewer";
import { getYouTubeId } from "@/lib/youtube";
import type { ResourceCategory, TeamResource } from "@/lib/supabase/types";

const CATEGORY_LABELS: Record<ResourceCategory, string> = {
  course: "Cours, guides…",
  tutorial: "Tutoriel, analyse…",
  playbook: "Playbook",
  psychology: "Psychologie",
  risk: "Gestion du risque",
  other: "Autre",
};

type Kind = "pdf" | "video" | "link";
type Filter = "all" | Kind;
type Source = "file" | "link";

function kindOf(resource: TeamResource): Kind {
  if (resource.resource_type === "pdf") return "pdf";
  return getYouTubeId(resource.external_url) ? "video" : "link";
}

function formatSize(bytes: number | null) {
  if (!bytes) return null;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function formatDate(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
}

function Thumbnail({ resource, kind }: { resource: TeamResource; kind: Kind }) {
  const youtubeId = kind === "video" ? getYouTubeId(resource.external_url) : null;
  const badge =
    kind === "pdf" ? (
      <span className="rounded-md bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">PDF</span>
    ) : kind === "video" ? (
      <span className="rounded-md bg-[#2563eb] px-1.5 py-0.5 text-[10px] font-bold text-white">VIDÉO</span>
    ) : (
      <span className="rounded-md bg-[#2563eb] px-1.5 py-0.5 text-[10px] font-bold text-white">LIEN</span>
    );

  return (
    <div className="relative h-40 overflow-hidden rounded-xl bg-gradient-to-br from-[#12163f] via-[#1b1f5c] to-[#1e3a8a]">
      {youtubeId ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`}
          alt=""
          className="h-full w-full object-cover"
        />
      ) : kind === "pdf" ? (
        <div className="flex h-full items-center justify-center">
          <span className="flex h-14 w-12 items-center justify-center rounded-lg bg-gradient-to-br from-[#93c5fd] to-[#2563eb] text-white shadow-lg">
            <FileText size={24} />
          </span>
        </div>
      ) : (
        <div
          className="h-full w-full opacity-80"
          style={{
            backgroundImage:
              "linear-gradient(90deg, transparent 0 10%, #34d399 10% 12%, transparent 12% 22%, #f43f5e 22% 24%, transparent 24% 36%, #34d399 36% 38%, transparent 38% 50%, #f43f5e 50% 52%, transparent 52% 64%, #34d399 64% 66%, transparent 66% 78%, #34d399 78% 80%, transparent 80%), linear-gradient(160deg, transparent 60%, rgba(59,130,246,.6) 61%, transparent 62%)",
          }}
        />
      )}
      {kind === "video" && (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#1b1f5c] shadow">
            <Play size={16} fill="currentColor" />
          </span>
        </span>
      )}
      <span className="absolute right-2 top-2">{badge}</span>
    </div>
  );
}

export function SupportLibrary({
  teamId,
  userId,
  resources,
  sharedStorage,
  initialQuery = "",
  initialResourceId,
}: {
  teamId: string;
  userId: string;
  resources: TeamResource[];
  sharedStorage: boolean;
  initialQuery?: string;
  initialResourceId?: string;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [sort, setSort] = useState<"recent" | "old" | "title">("recent");
  const [query, setQuery] = useState(initialQuery);
  const [chooser, setChooser] = useState(false);
  const [formSource, setFormSource] = useState<Source | null>(null);
  const [linkPlaceholder, setLinkPlaceholder] = useState<string | undefined>();
  const [openedState, setOpenedState] = useState<string | null>(initialResourceId ?? null);

  function setOpened(value: string | null) {
    setOpenedState(value);
    if (value === null && typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("ressource")) {
        url.searchParams.delete("ressource");
        window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
      }
    }
  }

  const opened = openedState;
  const [menu, setMenu] = useState<string | null>(null);
  const storedLocal = useSyncExternalStore(
    subscribeLocalResources,
    () => {
      try {
        return window.localStorage.getItem(`${LOCAL_RESOURCES_KEY}.${teamId}`) ?? "[]";
      } catch {
        return "[]";
      }
    },
    () => "[]"
  );

  const localResources = useMemo<TeamResource[]>(() => {
    try {
      return JSON.parse(storedLocal) as TeamResource[];
    } catch {
      return [];
    }
  }, [storedLocal]);

  const all = sharedStorage ? resources : localResources;
  const openedResource = opened ? all.find((resource) => resource.id === opened) ?? null : null;

  useEffect(() => {
    if (!chooser && !formSource && !opened) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setChooser(false);
        setFormSource(null);
        setOpened(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chooser, formSource, opened]);

  useEffect(() => {
    if (!opened) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [opened]);

  const counts = {
    all: all.length,
    pdf: all.filter((r) => kindOf(r) === "pdf").length,
    video: all.filter((r) => kindOf(r) === "video").length,
    link: all.filter((r) => kindOf(r) === "link").length,
  };

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = all.filter((resource) => {
      if (filter !== "all" && kindOf(resource) !== filter) return false;
      if (!q) return true;
      return `${resource.title} ${resource.file_name ?? ""} ${CATEGORY_LABELS[resource.category] ?? ""}`
        .toLowerCase()
        .includes(q);
    });
    return filtered.sort((a, b) => {
      if (sort === "title") return a.title.localeCompare(b.title, "fr");
      const da = new Date(a.created_at ?? 0).getTime();
      const db = new Date(b.created_at ?? 0).getTime();
      return sort === "recent" ? db - da : da - db;
    });
  }, [all, filter, query, sort]);

  function refresh() {
    if (sharedStorage) router.refresh();
  }

  function choose(source: Source, placeholder?: string) {
    setChooser(false);
    setLinkPlaceholder(placeholder);
    setFormSource(source);
  }

  const filters: { value: Filter; label: string; icon: typeof FileText; count: number }[] = [
    { value: "all", label: "Toutes", icon: Plus, count: counts.all },
    { value: "pdf", label: "PDF", icon: FileText, count: counts.pdf },
    { value: "video", label: "Vidéos", icon: Video, count: counts.video },
    { value: "link", label: "Liens", icon: LinkIcon, count: counts.link },
  ];

  const types: { label: string; detail: string; icon: typeof FileText; className: string; onClick: () => void }[] = [
    {
      label: "Fichier PDF",
      detail: "Cours, guide…",
      icon: FileText,
      className: "bg-rose-500 text-white",
      onClick: () => choose("file"),
    },
    {
      label: "Vidéo",
      detail: "Tutoriel, analyse…",
      icon: Play,
      className: "bg-[#2563eb] text-white",
      onClick: () => choose("link", "https://www.youtube.com/watch?v=..."),
    },
    {
      label: "Lien",
      detail: "Article, site…",
      icon: LinkIcon,
      className: "bg-blue-500 text-white",
      onClick: () => choose("link", "https://..."),
    },
    {
      label: "Autre fichier",
      detail: "PDF uniquement",
      icon: Folder,
      className: "bg-emerald-500 text-white",
      onClick: () => choose("file"),
    },
  ];

  return (
    <div className="space-y-4">
      <section className="resources-banner relative flex min-h-[120px] items-center overflow-hidden rounded-2xl px-4 py-5 sm:min-h-[170px] sm:px-8 sm:py-9">
        <div className="flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2563eb]/15 text-[#1d4ed8] sm:h-16 sm:w-16 sm:rounded-2xl">
              <BookOpen className="h-5 w-5 sm:h-[30px] sm:w-[30px]" />
            </span>
            <div className="min-w-0">
              <h1 className="text-xl font-bold leading-tight text-[#14183a] sm:text-3xl">Ressources Trading</h1>
              <p className="mt-0.5 max-w-[15rem] text-[11px] leading-snug text-[#3c4270] sm:max-w-none sm:text-xs">
                Accédez à vos cours, guides et ressources pour améliorer vos compétences
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setChooser(true)}
            className="btn-primary flex w-fit items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold sm:py-2.5"
          >
            <Plus size={15} />
            Ajouter une ressource
            <ChevronDown size={14} />
          </button>
        </div>
      </section>

      {!sharedStorage && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          La table partagée des ressources n&apos;est pas disponible dans la base de données.
          Les ressources ajoutées ici sont conservées uniquement dans ce navigateur.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {filters.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setFilter(item.value)}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                filter === item.value ? "pill-active" : "pill hover:text-heading"
              }`}
            >
              <item.icon size={13} />
              {item.label} ({item.count})
            </button>
          ))}
          <button
            type="button"
            onClick={() => setFilter("all")}
            className="pill flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium"
            title="Les fichiers acceptés sont les PDF"
          >
            <Folder size={13} />
            Autres (0)
          </button>
        </div>

        <div className="flex items-center gap-2">
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="pill flex items-center gap-1 rounded-full px-3 py-1.5 text-xs"
            >
              « {query} » <X size={12} />
            </button>
          )}
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as typeof sort)}
            aria-label="Trier"
            className="pill rounded-full px-3 py-1.5 text-xs"
          >
            <option value="recent">Plus récent</option>
            <option value="old">Plus ancien</option>
            <option value="title">Titre (A-Z)</option>
          </select>
          <div className="pill flex rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setView("grid")}
              aria-label="Affichage en grille"
              aria-pressed={view === "grid"}
              className={`rounded-md p-1.5 ${view === "grid" ? "pill-active" : ""}`}
            >
              <Grid2X2 size={14} />
            </button>
            <button
              type="button"
              onClick={() => setView("list")}
              aria-label="Affichage en liste"
              aria-pressed={view === "list"}
              className={`rounded-md p-1.5 ${view === "list" ? "pill-active" : ""}`}
            >
              <List size={14} />
            </button>
          </div>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="card border-dashed p-10 text-center text-sm text-muted">
          {all.length === 0
            ? "Aucune ressource pour le moment. Ajoutez un document PDF, une vidéo YouTube ou un lien."
            : "Aucune ressource ne correspond à cette sélection."}
        </div>
      ) : (
        <div
          className={
            view === "grid"
              ? "grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
              : "flex flex-col gap-3"
          }
        >
          {list.map((resource) => {
            const kind = kindOf(resource);
            const size = formatSize(resource.file_size_bytes);
            const date = formatDate(resource.created_at);
            return (
              <article
                key={resource.id}
                onClick={() => {
                  if (menu) setMenu(null);
                  setOpened(resource.id);
                }}
                className={`card relative min-w-0 cursor-pointer p-4 transition hover:-translate-y-0.5 hover:shadow-lg ${
                  view === "list" ? "grid gap-4 sm:grid-cols-[260px_minmax(0,1fr)]" : ""
                }`}
              >
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    setOpened(resource.id);
                  }}
                  className="block w-full text-left"
                  aria-label={`Ouvrir ${resource.title}`}
                >
                  <Thumbnail resource={resource} kind={kind} />
                </button>

                <div className="min-w-0">
                  <div className={view === "grid" ? "mt-4" : "pt-1"}>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setOpened(resource.id);
                      }}
                      className="block max-w-full truncate text-left text-base font-semibold text-heading hover:text-[#2563eb]"
                    >
                      {resource.title}
                    </button>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {CATEGORY_LABELS[resource.category] ?? resource.category}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--card-border)] pt-3 text-xs text-muted">
                    <div className="flex min-w-0 flex-wrap items-center gap-3">
                      {date && (
                        <span className="flex items-center gap-1">
                          <CalendarDays size={12} />
                          {date}
                        </span>
                      )}
                      {kind === "pdf" && size && (
                        <span className="flex items-center gap-1">
                          <Download size={12} />
                          {size}
                        </span>
                      )}
                      {kind === "video" && (
                        <span className="flex items-center gap-1">
                          <Clock size={12} />
                          Vidéo YouTube
                        </span>
                      )}
                      {kind === "link" && (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setOpened(resource.id);
                          }}
                          className="flex items-center gap-1 hover:text-[#2563eb]"
                        >
                          <LinkIcon size={12} />
                          Voir le lien
                        </button>
                      )}
                    </div>
                    <div className="relative" onClick={(event) => event.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setMenu(menu === resource.id ? null : resource.id)}
                        aria-label="Options"
                        className="rounded-md p-1 hover:bg-[#2563eb]/10"
                      >
                        <MoreVertical size={14} />
                      </button>
                      {menu === resource.id && (
                        <div className="card absolute bottom-full right-0 z-10 mb-1 w-40 p-1">
                          <button
                            type="button"
                            onClick={() => {
                              setOpened(resource.id);
                              setMenu(null);
                            }}
                            className="block w-full rounded-md px-3 py-1.5 text-left text-xs text-heading hover:bg-[#2563eb]/10"
                          >
                            {kind === "video" ? "Regarder" : kind === "pdf" ? "Lire le PDF" : "Ouvrir"}
                          </button>
                          {kind !== "pdf" && resource.external_url && /^https?:\/\//i.test(resource.external_url) && (
                            <a
                              href={resource.external_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block rounded-md px-3 py-1.5 text-xs text-heading hover:bg-[#2563eb]/10"
                            >
                              Nouvel onglet
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                </div>
              </article>
            );
          })}
        </div>
      )}

      {openedResource && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0f2a]/65 p-3 backdrop-blur-[3px] sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpened(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="resource-viewer-title"
            className={`card flex w-full flex-col overflow-hidden p-4 shadow-2xl sm:p-5 ${
              kindOf(openedResource) === "pdf"
                ? "h-[min(92vh,1000px)] max-w-6xl"
                : kindOf(openedResource) === "video"
                  ? "max-h-[92vh] max-w-5xl"
                  : "max-w-xl"
            }`}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-bold text-white ${
                    kindOf(openedResource) === "pdf" ? "bg-rose-500" : "bg-[#2563eb]"
                  }`}
                  style={{ color: "#ffffff" }}
                >
                  {kindOf(openedResource) === "pdf"
                    ? "PDF"
                    : kindOf(openedResource) === "video"
                      ? "VIDÉO"
                      : "LIEN"}
                </span>
                <div className="min-w-0">
                  <h2 id="resource-viewer-title" className="truncate text-lg font-semibold text-heading">
                    {openedResource.title}
                  </h2>
                  <p className="truncate text-xs text-muted">
                    {CATEGORY_LABELS[openedResource.category] ?? openedResource.category}
                    {formatDate(openedResource.created_at) ? ` · ${formatDate(openedResource.created_at)}` : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpened(null)}
                aria-label="Fermer"
                className="icon-button shrink-0 rounded-full p-1.5"
              >
                <X size={18} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto">
              <ResourceViewer key={openedResource.id} resource={openedResource} />
            </div>
          </div>
        </div>
      )}

      {chooser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#14183a]/30 p-4 backdrop-blur-[2px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setChooser(false);
          }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="choose-resource-title" className="card w-full max-w-xl p-5">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#2563eb] text-white">
                  <Plus size={16} />
                </span>
                <h2 id="choose-resource-title" className="text-base font-semibold text-heading">
                  Ajouter une ressource
                </h2>
              </div>
              <button type="button" onClick={() => setChooser(false)} aria-label="Fermer" className="text-muted hover:text-heading">
                <X size={18} />
              </button>
            </div>
            <p className="mt-3 text-xs text-muted">
              Choisissez le type de ressource que vous souhaitez ajouter :
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {types.map((type) => (
                <button
                  key={type.label}
                  type="button"
                  onClick={type.onClick}
                  className="flex flex-col items-center rounded-xl border border-[var(--card-border)] bg-[var(--input-bg)] px-2 py-4 text-center transition hover:border-[#93c5fd] hover:shadow-md"
                >
                  <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${type.className}`}>
                    <type.icon size={20} fill={type.label === "Vidéo" ? "currentColor" : "none"} />
                  </span>
                  <span className="mt-2 text-xs font-semibold text-heading">{type.label}</span>
                  <span className="text-[10px] text-muted">{type.detail}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {formSource && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#14183a]/30 p-4 backdrop-blur-[2px] sm:items-center"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setFormSource(null);
          }}
        >
          <div role="dialog" aria-modal="true" aria-label="Ajouter une ressource" className="relative w-full max-w-lg">
            <button
              type="button"
              onClick={() => setFormSource(null)}
              aria-label="Fermer"
              className="icon-button absolute right-3 top-3 z-10 rounded-full p-1.5"
            >
              <X size={16} />
            </button>
            <ResourceUploadModal
              key={`${formSource}-${linkPlaceholder ?? ""}`}
              teamId={teamId}
              userId={userId}
              sharedStorage={sharedStorage}
              initialSource={formSource}
              linkPlaceholder={linkPlaceholder}
              onUploaded={refresh}
            />
          </div>
        </div>
      )}
    </div>
  );
}
