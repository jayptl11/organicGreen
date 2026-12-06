import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Organic Green",
    short_name: "Organic Green",
    description: "Sản phẩm chăn nuôi, kiến thức và cộng đồng đối tác Organic Green.",
    lang: "vi",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f7f8f1",
    theme_color: "#234b36",
    icons: [
      { src: "/assets/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/assets/app-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/assets/app-icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
