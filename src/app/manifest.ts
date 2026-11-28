import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "GoRolê",
    short_name: "GoRolê",
    description: "Divida as despesas do rolê, veja quem deve a quem e acerte com o menor número de Pix.",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0d0d12",
    theme_color: "#0d0d12",
    shortcuts: [{ name: "Novo rolê", short_name: "Novo rolê", url: "/roles/novo" }],
    categories: ["finance", "social"],
    // On Android the installed app shows up in the share list; the service worker keeps the file and opens /compartilhar.
    share_target: {
      action: "/compartilhar/receber",
      method: "POST",
      enctype: "multipart/form-data",
      params: { files: [{ name: "documento", accept: ["image/jpeg", "image/png", "image/webp", "application/pdf"] }] },
    },
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
