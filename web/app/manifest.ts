import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Repertus",
    short_name: "Repertus",
    description: "Opere neidentificate UCMR-ADA, potrivite cu catalogul tău.",
    start_url: "/app",
    display: "standalone",
    background_color: "#f7f6f1",
    theme_color: "#f7f6f1",
    lang: "ro",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
