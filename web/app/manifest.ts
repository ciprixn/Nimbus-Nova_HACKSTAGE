import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Regăsit",
    short_name: "Regăsit",
    description: "Opere neidentificate UCMR-ADA, potrivite cu catalogul tău.",
    start_url: "/app",
    display: "standalone",
    background_color: "#f5f3ee",
    theme_color: "#f5f3ee",
    lang: "ro",
    icons: [{ src: "/favicon.ico", sizes: "any", type: "image/x-icon" }],
  };
}
