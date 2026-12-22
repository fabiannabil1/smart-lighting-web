import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lampu Kos",
    short_name: "Lampu",
    description: "Nyalakan dan matikan lampu kos",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#1f6460",
    theme_color: "#1f6460",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
