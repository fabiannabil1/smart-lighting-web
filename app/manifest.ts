import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lampu Rumah",
    short_name: "Lampu",
    description: "Kontrol lampu 7 node × 2 channel",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#efe8da",
    theme_color: "#efe8da",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
