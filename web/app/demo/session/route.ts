import { localPreview } from "@/lib/preview";

// This handler only talks to the isolated, loopback-only demo API.
// The browser never receives a seed password.
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (
    !localPreview ||
    !origin ||
    !["http://localhost:3186", "http://127.0.0.1:3186"].includes(origin) ||
    new URL(origin).host !== request.headers.get("host")
  )
    return new Response(null, { status: 404 });
  const role = new URL(request.url).searchParams.get("role");
  if (!role || !["manager", "autor", "editura", "admin"].includes(role))
    return new Response(null, { status: 400 });
  const password =
    role === "admin"
      ? process.env.STUDIO_ADMIN_PASSWORD
      : process.env.STUDIO_USER_PASSWORD;
  if (!password) return new Response(null, { status: 404 });
  const api = "http://127.0.0.1:8186/api/v1";
  const response = await fetch(api + "/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: role + "@regasit.local", password }),
    redirect: "error",
    cache: "no-store",
  });
  if (!response.ok) return new Response(null, { status: response.status });
  const { token } = await response.json();
  return Response.json({ token }, { headers: { "Cache-Control": "no-store" } });
}
