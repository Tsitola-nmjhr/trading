export const CERTIFICATION_BUCKET = "team-certifications";
export const MAX_CERTIFICATION_FILE_SIZE = 20 * 1024 * 1024;

export const CERTIFICATION_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
] as const;

export interface TeamCertification {
  id: string;
  team_id: string;
  author_id: string;
  firm_name: string;
  title: string;
  notes: string | null;
  file_path: string;
  file_name: string;
  file_size_bytes: number;
  mime_type: string;
  created_at: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function certificationFileUrl(id: string, download = false) {
  return `/api/certifications/files?id=${encodeURIComponent(id)}${download ? "&download=1" : ""}`;
}

export function isCertificationImage(mimeType: string, fileName: string) {
  return (
    mimeType.startsWith("image/") &&
    mimeType !== "image/svg+xml" &&
    !/\.svg$/i.test(fileName)
  );
}

export function isCertificationPdf(mimeType: string, fileName: string) {
  return mimeType === "application/pdf" || /\.pdf$/i.test(fileName);
}

export function certificationPathBelongsToTeam(path: string, teamId: string) {
  const parts = path.split("/");
  return (
    parts.length === 3 &&
    parts[0] === teamId &&
    parts.every((part) => part !== "" && part !== "." && part !== "..") &&
    !path.includes("\\")
  );
}

export function isUuid(value: string) {
  return UUID.test(value);
}

export function acceptedCertificationFile(file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const typeAllowed =
    (CERTIFICATION_MIME_TYPES as readonly string[]).includes(file.type) ||
    (file.type === "" && ["pdf", "png", "jpg", "jpeg", "webp", "gif"].includes(extension));
  return typeAllowed;
}

export function certificationContentType(file: File) {
  if ((CERTIFICATION_MIME_TYPES as readonly string[]).includes(file.type)) return file.type;
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (extension === "pdf") return "application/pdf";
  if (extension === "png") return "image/png";
  if (extension === "jpg" || extension === "jpeg") return "image/jpeg";
  if (extension === "webp") return "image/webp";
  if (extension === "gif") return "image/gif";
  return "application/octet-stream";
}
