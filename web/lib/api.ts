// Client for the Regăsit API (contract in docs/SPLIT.md).

export const API = process.env.NEXT_PUBLIC_API ?? "http://localhost:8000/api/v1";
const TOKEN_KEY = "regasit_token";

export const getToken = () =>
  typeof window === "undefined" ? null : window.localStorage.getItem(TOKEN_KEY);
export const setToken = (t: string | null) => {
  if (t) window.localStorage.setItem(TOKEN_KEY, t);
  else window.localStorage.removeItem(TOKEN_KEY);
};

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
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

export const upload = <T,>(path: string, file: File) => {
  const fd = new FormData();
  fd.append("file", file);
  return api<T>(path, { method: "POST", body: fd });
};

// ---- types ----------------------------------------------------------------

export type Page<T> = { items: T[]; total: number; page: number; page_size: number };

export type User = { id: number; name: string; email: string; role: "admin" | "reviewer" | "viewer"; is_superuser?: boolean };
export type Account = { id: number; name: string; type: "publisher" | "author" | "manager" };
export type Me = { user: User; account: Account; demo: boolean; thresholds_calibrated: boolean };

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
export type Run = { id: number; status: "running" | "done" | "failed"; groups?: number; candidates?: number };
