import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tone Team", short_name: "Tone", start_url: "/", display: "standalone",
    background_color: "#efe7dc", theme_color: "#efe7dc",
    icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }],
  };
}
