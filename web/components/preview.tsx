"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { LayoutGrid } from "lucide-react";
import { API, setAuthor, setToken } from "@/lib/api";
import { MotionToggle } from "./theme-toggle";

const pending = new Map<string, Promise<string>>();
function session(role: string) {
  const key = "preview-" + role;
  const existing = pending.get(key);
  if (existing) return existing;
  const task = (async () => {
    const token = sessionStorage.getItem(key);
    if (
      token &&
      (
        await fetch(API + "/me", {
          headers: { Authorization: "Bearer " + token },
          cache: "no-store",
        })
      ).ok
    )
      return token;
    const res = await fetch("/demo/session?role=" + role, { method: "POST" });
    if (!res.ok)
      throw Error(
        res.status === 429
          ? "Prea multe schimbări de cont. Reîncearcă într-un minut."
          : "Nu pot deschide contul demonstrativ.",
      );
    const data = await res.json();
    sessionStorage.setItem(key, data.token);
    return data.token as string;
  })().finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}

function AutoSession({
  mode,
  children,
}: {
  mode: "admin" | "user";
  children: ReactNode;
}) {
  const [ready, setReady] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    const requested = new URLSearchParams(location.search).get("as");
    const chosen = requested || sessionStorage.getItem("preview-role");
    const role =
      mode === "admin"
        ? "admin"
        : location.pathname === "/app/artisti"
          ? "manager"
          : chosen === "manager" || chosen === "autor"
            ? chosen
            : "editura";
    session(role)
      .then((token) => {
        if (!live) return;
        if (role === "admin") sessionStorage.setItem("regasit_platform", token);
        else {
          if (sessionStorage.getItem("preview-role") !== role) setAuthor(null);
          sessionStorage.setItem("preview-role", role);
          setToken(token);
        }
        setReady(true);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [mode]);
  if (!ready)
    return (
      <div className="demo-wait">
        {error || "Se deschide previzualizarea…"}
        {error && <button onClick={() => location.reload()}>Reîncearcă</button>}
      </div>
    );
  return children;
}

export function Preview({ children }: { children: ReactNode }) {
  const path = usePathname();
  const mode =
    path === "/admin"
      ? "admin"
      : path === "/app" || path.startsWith("/app/")
        ? "user"
        : null;
  return (
    <>
      {mode ? (
        <AutoSession key={mode} mode={mode}>
          {children}
        </AutoSession>
      ) : (
        children
      )}
      {path !== "/demo" && (
        <div className="demo-dock">
          <a href="/demo" aria-label="Toate paginile demo">
            <LayoutGrid size={16} />
            Demo
          </a>
          <MotionToggle />
        </div>
      )}
    </>
  );
}
