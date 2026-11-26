import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Futeboladas — Gestão de Jogos entre Amigos",
    short_name: "Futeboladas",
    description:
      "Organiza jogos de futebol entre amigos, confirma presenças e gera equipas equilibradas automaticamente.",
    start_url: "/",
    display: "standalone",
    background_color: "#090d12",
    theme_color: "#059669",
    orientation: "portrait",
    lang: "pt-PT",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
