"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  Search,
} from "lucide-react";
import { ROLE } from "@/lib/ro";
import {
  call,
  base,
  number,
  cols,
  labels,
  filters,
  sections,
  terms,
  value,
  csv,
  type Row,
  type Kind,
  type Summary,
  type Section,
} from "./data";
import { Financial, Modal } from "./desk";

type Go = (k: Section, params?: string) => void;
type List = { total: number; items: Row[] };
function Roles({ role }: { role?: string }) {
  return (
    <label>
      Rol
      <select name="role" defaultValue={role || "reviewer"}>
        {Object.entries(ROLE).map(([v, n]) => (
          <option key={v} value={v}>
            {n}
          </option>
        ))}
      </select>
    </label>
  );
}
function Identity({ row }: { row?: Row }) {
  return (
    <>
      <label>
        Nume
        <input
          name="name"
          required
          maxLength={150}
          defaultValue={String(row?.name || "")}
        />
      </label>
      <label>
        E-mail
        <input
          type="email"
          name="email"
          required
          defaultValue={String(row?.email || "")}
        />
      </label>
    </>
  );
}
function Password() {
  return (
    <label>
      Parolă nouă
      <input
        type="password"
        autoComplete="new-password"
        name="password"
        minLength={10}
        maxLength={72}
        required
      />
    </label>
  );
}
function Drawer({
  row: r,
  kind: k,
  done,
  go,
  account,
}: {
  row: Row | null;
  kind: Kind;
  done: () => void;
  go: Go;
  account: string;
}) {
  const [err, setErr] = useState(""),
    [busy, setBusy] = useState(false);
  const perform = async (
    path: string,
    body: unknown,
    method = "POST",
    warning = "",
  ) => {
    if (busy || (warning && !window.confirm(warning))) return;
    setBusy(true);
    setErr("");
    try {
      await call(path, method, body);
      done();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const action =
    (fn: (v: Record<string, string>) => void) =>
    (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      fn(
        Object.fromEntries(new FormData(e.currentTarget)) as Record<
          string,
          string
        >,
      );
    };
  const userPath = base + "/users/" + r?.id;
  return (
    <fieldset disabled={busy}>
      <h2>
        {sections[k]} {r ? "· #" + r.id : "· Adaugă"}
      </h2>
      {err && <p role="alert">{err}</p>}
      {!r && k === "ledger" && (
        <form
          onSubmit={action((v) =>
            perform(
              base + "/ledger",
              {
                day: v.day,
                reference: v.reference,
                amount:
                  Math.round(Number(v.amount) * 100) *
                  (v.kind === "refund" ? -1 : 1),
              },
              "POST",
              "Înregistrezi această operațiune? Corecțiile se fac printr-o înregistrare separată.",
            ),
          )}
        >
          <label>
            Operațiune
            <select name="kind">
              <option value="payment">Încasare</option>
              <option value="refund">Rambursare</option>
            </select>
          </label>
          <label>
            Data
            <input
              type="date"
              name="day"
              required
              max={new Date().toISOString().slice(0, 10)}
              defaultValue={new Date().toISOString().slice(0, 10)}
            />
          </label>
          <label>
            Referință unică
            <input
              name="reference"
              minLength={2}
              maxLength={100}
              required
              placeholder="Cod intern, fără date personale"
            />
          </label>
          <label>
            Sumă (RON)
            <input
              type="number"
              step=".01"
              min=".01"
              max="1000000000"
              name="amount"
              required
            />
          </label>
          <button className="solid">Înregistrează</button>
        </form>
      )}
      {!r && k === "users" && (
        <form
          onSubmit={action((v) =>
            perform("/admin/users", { ...v, account_id: Number(v.account_id) }),
          )}
        >
          <label>
            ID cont
            <input
              name="account_id"
              type="number"
              required
              min={1}
              defaultValue={account}
            />
          </label>
          <Identity />
          <Roles />
          <Password />
          <button className="solid">Creează utilizator</button>
        </form>
      )}
      {r && (
        <>
          <dl>
            {Object.keys(r)
              .filter((key) => key !== "family")
              .map((key) => (
                <div key={key}>
                  <dt>{labels[key] || key}</dt>
                  <dd>{value(key, r[key])}</dd>
                </div>
              ))}
          </dl>
          {k === "users" && !r.is_superuser && (
            <>
              <form
                onSubmit={action((v) =>
                  perform(
                    "/admin/users/" + r.id,
                    { role: v.role },
                    "PATCH",
                    "Schimbi rolul utilizatorului?",
                  ),
                )}
              >
                <Roles role={String(r.role)} />
                <button>Salvează rolul</button>
              </form>
              <details>
                <summary>Editează profilul</summary>
                <form
                  onSubmit={action((v) =>
                    perform(userPath, { ...v, action: "profile" }),
                  )}
                >
                  <Identity row={r} />
                  <button>Actualizează profilul</button>
                </form>
              </details>
              <details>
                <summary>Resetează parola</summary>
                <form
                  onSubmit={action((v) =>
                    perform(
                      userPath,
                      { ...v, action: "password" },
                      "POST",
                      "Schimbi parola și închizi toate sesiunile utilizatorului?",
                    ),
                  )}
                >
                  <Password />
                  <button>Salvează parola</button>
                </form>
              </details>
              <button
                onClick={() =>
                  perform(
                    userPath,
                    { action: "revoke" },
                    "POST",
                    "Închizi toate sesiunile acestui utilizator?",
                  )
                }
              >
                Revocă sesiunile
              </button>
              <button
                className="danger"
                onClick={() =>
                  perform(
                    "/admin/users/" + r.id,
                    { active: r.status !== "active" },
                    "PATCH",
                    r.status === "active"
                      ? "Suspendarea închide toate sesiunile. Continui?"
                      : "Reactivezi contul?",
                  )
                }
              >
                {r.status === "active"
                  ? "Suspendă accesul"
                  : "Reactivează accesul"}
              </button>
            </>
          )}
          {k === "accounts" && (
            <>
              <div className="actions">
                {(
                  [
                    "users",
                    "sessions",
                    "works",
                    "sources",
                    "runs",
                    "matches",
                    "claims",
                    "decisions",
                    "tickets",
                  ] as const
                ).map((s) => (
                  <button key={s} onClick={() => go(s, "account=" + r.id)}>
                    {sections[s]} ↗
                  </button>
                ))}
              </div>
              <form
                onSubmit={action((v) =>
                  perform(
                    base + "/accounts/" + r.id,
                    { strong: Number(v.strong), review: Number(v.review) },
                    "PUT",
                    "Pragurile vor fi folosite la următoarea rulare a contului. Continui?",
                  ),
                )}
              >
                <h3>Praguri necalibrate</h3>
                <label>
                  Sugestie puternică
                  <input
                    required
                    type="number"
                    step="any"
                    name="strong"
                    defaultValue={String(r.strong_min)}
                  />
                </label>
                <label>
                  Verificare
                  <input
                    required
                    type="number"
                    step="any"
                    name="review"
                    defaultValue={String(r.review_min)}
                  />
                </label>
                <button>Salvează pragurile</button>
              </form>
            </>
          )}
          {k === "sessions" && (
            <button onClick={() => go("users", "q=%23" + r.user_id)}>
              Deschide utilizatorul ↗
            </button>
          )}
          {k === "tickets" && (
            <form
              onSubmit={action((v) =>
                perform(base + "/tickets/" + r.id, v, "PUT"),
              )}
            >
              <label>
                Răspuns vizibil în cont
                <textarea
                  name="answer"
                  defaultValue={String(r.answer)}
                  rows={6}
                  maxLength={3500}
                />
              </label>
              <label>
                Stare
                <select
                  name="status"
                  defaultValue={
                    r.status === "open" ? "answered" : String(r.status)
                  }
                >
                  {filters.tickets?.map((s) => (
                    <option value={s} key={s}>
                      {terms[s]}
                    </option>
                  ))}
                </select>
              </label>
              <button className="solid">Salvează răspunsul</button>
            </form>
          )}
        </>
      )}
    </fieldset>
  );
}

export default function Records({
  kind: k,
  data,
  tick,
  reload,
  go,
}: {
  kind: Kind;
  data: Summary;
  tick: number;
  reload: () => void;
  go: Go;
}) {
  const sp = useSearchParams(),
    account = sp.get("account") || "";
  const [q, setQ] = useState(sp.get("q") || ""),
    [filter, setFilter] = useState(sp.get("filter") || ""),
    [page, setPage] = useState(1);
  const [result, setResult] = useState<{ path: string; data: List }>(),
    [err, setErr] = useState(""),
    [note, setNote] = useState("");
  const [selected, select] = useState<Row | null | undefined>();
  const path =
    base +
    "/records/" +
    k +
    "?" +
    new URLSearchParams({
      page: String(page),
      page_size: "20",
      q,
      filter,
      account,
    });
  const response = result?.path === path ? result.data : undefined;
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      call<List>(path)
        .then((data) => {
          if (active) {
            setResult({ path, data });
            setErr("");
          }
        })
        .catch((e) => {
          if (active) setErr(e.message);
        });
    }, 160);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [path, tick]);
  async function verify() {
    try {
      const res = await call<{
        ok: boolean;
        checked: number;
        first_broken_id: number;
      }>("/admin/audit/verify");
      setNote(
        res.ok
          ? "Lanțuri valide · " + res.checked + " decizii verificate"
          : "Integritate compromisă la decizia #" + res.first_broken_id,
      );
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  return (
    <>
      {k === "ledger" && <Financial data={data} />}
      {k === "requests" && (
        <p>
          Ultimele aproximativ 10.000 de cereri API. Parametrii, IP-urile și
          conținutul cererilor sunt excluse.
        </p>
      )}
      {k === "sessions" && (
        <p>Sesiuni neexpirate. O sesiune validă nu indică prezența online.</p>
      )}
      {err && <p role="alert">{err}</p>}
      {note && <p role="status">{note}</p>}
      <div className="tools">
        <label className="query">
          <Search size={16} />
          <input
            aria-label="Caută în înregistrări"
            value={q}
            placeholder="Caută după text sau ID…"
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </label>
        {filters[k] && (
          <select
            aria-label="Filtrează"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Toate</option>
            {filters[k]?.map((f) => (
              <option key={f} value={f}>
                {k === "requests" ? f + "xx" : terms[f]}
              </option>
            ))}
          </select>
        )}
        {account && <button onClick={() => go(k)}>Cont #{account} ×</button>}
        <span className="spacer" />
        {k === "decisions" && (
          <button onClick={verify}>Verifică integritatea</button>
        )}
        <button
          disabled={!response?.items.length}
          onClick={() => response && csv(response.items, k)}
        >
          <Download size={15} />
          CSV · pagina
        </button>
        {(k === "users" || k === "ledger") && (
          <button className="solid" onClick={() => select(null)}>
            <Plus size={16} />
            Adaugă
          </button>
        )}
      </div>
      <div className="panel gridbox">
        <div className="scroller">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                {cols[k].map((c) => (
                  <th key={c}>{labels[c]}</th>
                ))}
                <th aria-label="Detalii" />
              </tr>
            </thead>
            <tbody>
              {response?.items.map((r) => (
                <tr key={r.id} onClick={() => select(r)}>
                  <td>#{r.id}</td>
                  {cols[k].map((c) => (
                    <td key={c} title={c==="role" && r.is_superuser ? "Superadmin" : value(c, r[c])}>
                      <span
                        className={
                          ([
                            "status",
                            "role",
                            "kind",
                            "top_band",
                            "code",
                          ].includes(c) &&
                            k !== "sources") ||
                          c === "status"
                            ? "tag"
                            : ""
                        }
                        data-state={r[c]}
                      >
                        {c==="role" && r.is_superuser ? "Superadmin" : value(c, r[c])}
                      </span>
                    </td>
                  ))}
                  <td>
                    <button aria-label={"Detalii #" + r.id}>
                      <ChevronRight size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!response && !err && <p className="empty">Se încarcă…</p>}
        {response && !response.items.length && (
          <p className="empty">
            {q || filter || account
              ? "Niciun rezultat pentru filtrele alese."
              : "Nu există înregistrări încă."}
          </p>
        )}
        <div className="paging">
          <span>{response ? number(response.total) + " în total" : "…"}</span>
          <button
            aria-label="Anterior"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          {page} / {Math.max(1, Math.ceil((response?.total || 0) / 20))}
          <button
            aria-label="Următor"
            disabled={!response || page * 20 >= response.total}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
      {selected !== undefined && (
        <Modal close={() => select(undefined)}>
          <Drawer
            kind={k}
            row={selected}
            account={account}
            go={go}
            done={() => {
              setNote("Modificări salvate.");
              select(undefined);
              reload();
            }}
          />
        </Modal>
      )}
    </>
  );
}
