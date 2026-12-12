import { API } from "@/lib/api";
import {
  ACCOUNT,
  ACTION,
  BAND,
  CLAIM_STATUS,
  OUTCOME,
  ROLE,
  SOURCE_STATUS,
  STATUS,
} from "@/lib/ro";

export const sections = {
  overview: "Prezentare generală",
  users: "Utilizatori",
  accounts: "Conturi",
  sessions: "Sesiuni",
  tickets: "Suport",
  works: "Catalog",
  sources: "Liste încărcate",
  runs: "Rulări",
  matches: "Potriviri",
  claims: "Dosare",
  confirmations: "Confirmări",
  ledger: "Venituri",
  decisions: "Decizii",
  operations: "Acțiuni administrative",
  requests: "Jurnal API",
  system: "Sistem",
};
export type Section = keyof typeof sections;
export type Kind = Exclude<Section, "overview" | "system">;
export type Row = Record<string, string | number | null> & { id: number };
export type Summary = {
  user: { id: number; email: string; name: string };
  stats: Record<string, number>;
  daily: ({ day: string } & Record<string, number | string>)[];
  recent: Row[];
  time: string;
  version: string;
  uptime: number;
  runtime: string;
  jobs: number;
  slots: number;
  connections: number;
};
export const groups: [string, Section[]][] = [
  [
    "Platformă",
    ["overview", "users", "accounts", "sessions", "tickets", "ledger"],
  ],
  [
    "Procesare",
    ["works", "sources", "runs", "matches", "claims", "confirmations"],
  ],
  ["Monitorizare", ["decisions", "operations", "requests", "system"]],
];
export const cols: Record<Kind, string[]> = {
  users: ["name", "email", "account", "role", "status", "sessions"],
  accounts: ["name", "type", "users", "works", "sources", "claims"],
  sessions: ["email", "name", "created_at", "expires_at"],
  tickets: ["subject", "email", "status", "updated_at"],
  ledger: ["reference", "day", "kind", "amount", "actor_id"],
  works: ["title", "account", "work_no", "iswc", "writers"],
  sources: ["filename", "account", "status", "rows", "uploaded_at"],
  runs: ["account", "status", "groups_n", "candidates_n", "started_at"],
  matches: ["title", "account", "top_band", "status", "usage_index"],
  claims: ["title", "account", "status", "created_at"],
  confirmations: ["title", "account", "status", "expires_at"],
  decisions: ["title", "account", "action", "actor", "ts"],
  operations: ["action", "actor_id", "target", "ts"],
  requests: ["route", "code", "duration_ms", "ts"],
};
export const filters: Partial<Record<Kind, string[]>> = {
  users: ["active", "inactive"],
  accounts: Object.keys(ACCOUNT),
  tickets: ["open", "answered", "closed"],
  ledger: ["payment", "refund"],
  sources: Object.keys(SOURCE_STATUS),
  runs: ["running", "done", "failed"],
  matches: Object.keys(STATUS),
  claims: Object.keys(CLAIM_STATUS),
  confirmations: ["pending", "expired", ...Object.keys(OUTCOME)],
  decisions: Object.keys(ACTION),
  requests: ["2", "3", "4", "5"],
};
export const labels: Record<string, string> = {
  id: "ID",
  name: "Nume",
  email: "E-mail",
  account: "Cont",
  role: "Rol",
  status: "Stare",
  sessions: "Sesiuni",
  type: "Tip",
  users: "Utilizatori",
  works: "Opere",
  sources: "Liste",
  claims: "Dosare",
  created_at: "Creat",
  expires_at: "Expiră",
  subject: "Subiect",
  updated_at: "Actualizat",
  day: "Data",
  reference: "Referință",
  kind: "Tip",
  amount: "Sumă",
  actor_id: "ID operator",
  title: "Titlu",
  work_no: "Cod",
  iswc: "ISWC",
  writers: "Autori",
  filename: "Fișier",
  rows: "Rânduri",
  uploaded_at: "Încărcat",
  groups_n: "Grupuri",
  candidates_n: "Candidați",
  started_at: "Pornit",
  top_band: "Categorie",
  usage_index: "Indice",
  action: "Acțiune",
  actor: "Operator",
  ts: "Data și ora",
  target: "ID vizat",
  route: "Rută",
  code: "Cod",
  duration_ms: "Durată",
  is_superuser: "Acces platformă",
  account_id: "ID cont",
  last_session: "Ultima sesiune păstrată",
  parent_id: "Cont părinte",
  strong_min: "Prag puternic",
  review_min: "Prag verificare",
  user_id: "ID utilizator",
  message: "Mesaj",
  answer: "Răspuns",
  label: "Casă de discuri",
  alt_titles: "Titluri alternative",
  performers: "Interpreți",
  pages: "Pagini",
  uploaded_by: "Încărcat de",
  checks: "Verificări",
  error: "Eroare",
  finished_at: "Finalizat",
  started_by: "Pornit de",
  stats: "Statistici",
  top_total: "Scor",
  run_id: "ID rulare",
  source_codes: "Coduri liste",
  flags: "Observații",
  confirmed_work_id: "Operă confirmată",
  created_by: "Creat de",
  group_ids: "Grupuri",
  checklist: "Listă de control",
  claim_id: "ID dosar",
  answered_at: "Răspuns primit",
  group_id: "ID grup",
  work_id: "ID operă",
  reason_code: "Motiv",
  hash: "Amprentă",
  prev_hash: "Amprentă anterioară",
  detail: "Detalii",
  family: "Clasă HTTP",
};
export const terms: Record<string, string> = {
  ...ACCOUNT,
  ...ACTION,
  ...BAND,
  ...CLAIM_STATUS,
  ...OUTCOME,
  ...ROLE,
  ...SOURCE_STATUS,
  ...STATUS,
  active: "Activ",
  inactive: "Suspendat",
  open: "Deschis",
  closed: "Închis",
  answered: "Cu răspuns",
  running: "În curs",
  done: "Finalizat",
  expired: "Expirat",
  payment: "Încasare",
  refund: "Rambursare",
  "user.create": "Creare utilizator",
  "user.edit": "Modificare acces",
  "user.revoke": "Revocare sesiuni",
  "user.profile": "Modificare profil",
  "user.password": "Resetare parolă",
  "ledger.add": "Înregistrare venituri",
  "account.thresholds": "Modificare praguri",
  "ticket.answered": "Răspuns la tichet",
  "ticket.closed": "Închidere tichet",
  "ticket.open": "Redeschidere tichet",
};
export const money = (n: number) =>
  new Intl.NumberFormat("ro-RO", { style: "currency", currency: "RON" }).format(
    n / 100,
  );
export const number = (n: number) => n.toLocaleString("ro-RO");
export const date = (v: string) =>
  new Date(v).toLocaleString("ro-RO", {
    dateStyle: "short",
    timeStyle: "short",
  });
export function value(key: string, v: Row[string]) {
  if (v === null || v === "" || v === "[]") return "—";
  if (key === "amount") return money(Number(v));
  if (key === "duration_ms") return v + " ms";
  if (key === "ts" || key.endsWith("_at") || key === "last_session")
    return date(String(v));
  if (key === "is_superuser") return v ? "Da" : "Nu";
  if (
    ["role", "status", "action", "type", "kind", "top_band"].includes(key) &&
    Object.hasOwn(terms, String(v))
  )
    return terms[v];
  if (typeof v === "string" && /^[\[{]/.test(v)) {
    try {
      return JSON.stringify(JSON.parse(v), null, 2);
    } catch {}
  }
  return String(v);
}
export const base = "/admin/platform";
export const key = "regasit_platform";
export async function call<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const token = sessionStorage.getItem(key);
  const res = await fetch(API + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (
      (res.status === 401 || res.status === 403) &&
      token &&
      sessionStorage.getItem(key) === token &&
      (res.status === 401 || data?.error?.code === "platform_only")
    ) {
      sessionStorage.removeItem(key);
      window.dispatchEvent(new Event("platform-exit"));
    }
    throw new Error(data?.error?.message_ro || "Cererea a eșuat.");
  }
  return data as T;
}
export function csv(rows: Row[], kind: Kind) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const cell = (x: unknown) => {
    const s = String(x ?? "");
    return (
      '"' +
      (typeof x === "string" && /^[\s]*[=+@-]/.test(s) ? "'" : "") +
      s.replaceAll('"', '""') +
      '"'
    );
  };
  const body = [
    keys.map((k) => labels[k] || k),
    ...rows.map((r) =>
      keys.map((k) => (k === "amount" ? Number(r[k]) / 100 : r[k])),
    ),
  ]
    .map((row) => row.map(cell).join(";"))
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\uFEFF" + body], { type: "text/csv;charset=utf-8" }),
  );
  a.download = "repertus-" + kind + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
