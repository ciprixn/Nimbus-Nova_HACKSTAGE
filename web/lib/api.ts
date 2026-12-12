import { localPreview } from "./preview";

// Client for the Repertus API (contract in docs/SPLIT.md).

export const API = process.env.NEXT_PUBLIC_API ?? "http://localhost:8000/api/v1";
const storage = () => localPreview ? window.sessionStorage : window.localStorage;
const TOKEN_KEY = "regasit_token";

export const getToken = () =>
  typeof window === "undefined" ? null : storage().getItem(TOKEN_KEY);
export const setToken = (t: string | null) => {
  if (t) storage().setItem(TOKEN_KEY, t);
  else storage().removeItem(TOKEN_KEY);
};

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const AUTHOR_KEY = "regasit_author";
export const getAuthor = (): { id: number; name: string } | null => {
  if (typeof window === "undefined") return null;
  try {
    return JSON.parse(storage().getItem(AUTHOR_KEY) ?? "null");
  } catch {
    return null;
  }
};
export const setAuthor = (a: { id: number; name: string } | null) => {
  if (a) storage().setItem(AUTHOR_KEY, JSON.stringify(a));
  else storage().removeItem(AUTHOR_KEY);
};

// A manager acts for one author at a time: scoped requests carry ?author_id=.
// The user's own account (erasure, export) is never scoped to an author either.
const UNSCOPED = /^\/(auth|roster|admin|confirm|me\/export)/;
function scoped(path: string) {
  const a = getAuthor();
  if (!a || UNSCOPED.test(path)) return path;
  return `${path}${path.includes("?") ? "&" : "?"}author_id=${a.id}`;
}

export async function api<T>(rawPath: string, init: RequestInit = {}): Promise<T> {
  const path = scoped(rawPath);
  const headers = new Headers(init.headers);
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, "network", "Nu pot contacta serverul. Verifică dacă API-ul rulează.");
  }
  if (!res.ok) {
    let code = "error";
    let message = `Eroare ${res.status}`;
    try {
      const body = await res.json();
      code = body?.error?.code ?? code;
      message = body?.error?.message_ro ?? message;
    } catch {}
    throw new ApiError(res.status, code, message);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const post = <T,>(path: string, body?: unknown) =>
  api<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

export const send = <T,>(method: "PUT" | "PATCH" | "DELETE", path: string, body?: unknown) =>
  api<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

export async function download(path: string, fallbackName: string) {
  const res = await fetch(`${API}${scoped(path)}`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) throw new ApiError(res.status, "download", "Descărcarea a eșuat.");
  const name = /filename="?([^";]+)"?/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Erases the signed-in user (and the whole account when they are its last admin). Not scoped to an author. */
export async function deleteAccount() {
  const res = await fetch(`${API}/me`, { method: "DELETE", headers: { Authorization: `Bearer ${getToken()}` } }).catch(() => null);
  if (!res) throw new ApiError(0, "network", "Nu pot contacta serverul. Verifică dacă API-ul rulează.");
  if (!res.ok) {
    let message = `Eroare ${res.status}`;
    try { message = (await res.json())?.error?.message_ro ?? message; } catch {}
    throw new ApiError(res.status, "delete", message);
  }
  setToken(null);
  setAuthor(null);
}

export const upload = <T,>(path: string, file: File) => {
  const fd = new FormData();
  fd.append("file", file);
  return api<T>(path, { method: "POST", body: fd });
};

// ---- types ----------------------------------------------------------------

export type Page<T> = { items: T[]; total: number; page: number; page_size: number };

export type User = { id: number; name: string; email: string; role: "admin" | "reviewer" | "viewer"; is_superuser?: boolean };
export type Account = { id: number; name: string; type: "publisher" | "author" | "manager" };
export type Me = { user: User; account: Account; home_account?: Account; demo: boolean; thresholds_calibrated: boolean };

export type Stats = {
  sources: number; lines: number; lines_insufficient: number; groups: number;
  groups_with_candidate: number; strong: number; review: number; confirmed: number;
  rejected: number; unsure: number; performer_only_refused: number; works?: number;
  pending?: number; last_run_id?: number | null; demo: boolean; thresholds_calibrated: boolean;
};

export type Check = { name: string; ok: boolean; blocking: boolean; detail: string };
export type Source = {
  id: number; cmo: string; code: string; kind: "concert" | "ambient" | "unknown";
  filename: string; sha256: string; pages: number | null; rows: number | null;
  status: "parsing" | "parsed" | "quarantined" | "failed"; checks: Check[];
  error?: string | null; uploaded_at: string; uploaded_by: string | number | null;
};

export type Writer = { id: number; last_name: string; first_name: string; role: string; ipi: string; pr_share: number | null };
export type Work = {
  id: number; work_no: string; title: string; alt_titles: string[]; iswc: string;
  writers: Writer[]; performers: string[]; label: string; nota: string;
};

export type Band = "STRONG" | "REVIEW";
export type Status = "pending" | "confirmed" | "rejected" | "unsure";
export type QueueItem = {
  group_id: number; title: string; writers: string[]; performers: string[]; kind: string;
  source_codes: string[]; line_count: number; usage_units: number; usage_index: number | null;
  flags: string[]; status: Status;
  top: { work_id: number; title: string; total: number; band: Band } | null;
};
export type Evidence = {
  field: string; level: string; weight: number; usage_value: string; catalogue_value: string; score: number | null;
};
export type Candidate = { work: Work; total: number; band: Band; gates: string[]; evidence: Evidence[] };
export type Line = { cmo_line_id: string; source_code: string; page: number | null; raw: Record<string, string> };
export type Decision = {
  id: number; action: "CONFIRM" | "REJECT" | "UNSURE" | "UNDO"; work_id: number | null;
  actor: string; ts: string; reason_code: string | null; note: string | null;
};
export type GroupDetail = { group: QueueItem; lines: Line[]; candidates: Candidate[]; decisions: Decision[] };
export type Run = {
  id: number; status: "running" | "done" | "failed"; groups: number; candidates: number;
  started_at: string; finished_at: string | null; started_by: string; error: string | null;
};

export type Confirmation = {
  id: number; writer_id: number; writer_name: string; expires_at: string;
  outcome: "DA" | "NU" | "NU_STIU" | null; share_ok: boolean | null; comment: string | null; answered_at: string | null;
};
export type Claim = {
  id: number; work: Work; group_ids: number[]; status: "draft" | "ready" | "handed_over";
  checklist: { item: string; done: boolean }[]; created_at: string; created_by: string; notice: string;
  confirmations: Confirmation[]; lines?: Line[]; line_count?: number;
};
export type ConfirmLink = { url: string; token: string; qr_svg: string; expires_at: string };
export type PublicConfirm = {
  work_title: string; writers: { name: string; pr_share: number | null; is_you: boolean }[];
  account_name: string; lines_summary: string; expires_at: string; answered: boolean;
  outcome: "DA" | "NU" | "NU_STIU" | null; notice: string;
};
export type ValidationResult = {
  rule_code: string; severity: "ERROR" | "WARNING" | "INFO"; field: string; message_ro: string; work_id?: number;
};
export type AdminUser = User & { active: boolean; account: string; account_type: string };
export type AuditEvent = {
  id: number; group_id: number; action: string; work_id: number | null; actor: string; ts: string;
  reason_code: string | null; note: string | null; prev_hash: string; hash: string;
};
export type Settings = { strong_min: number; review_min: number; llm_enabled: boolean; thresholds_calibrated: boolean };
export type RosterEntry = { id: number; name: string; type: string; email: string | null };
