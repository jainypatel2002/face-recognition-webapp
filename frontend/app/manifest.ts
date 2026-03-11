import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Private Face Recognition",
    short_name: "FaceAuth",
    description: "Secure private face recognition with mobile capture and audit logs.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#09131b",
    theme_color: "#0d5f4a",
    icons: [
      {
        src: "/icons/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}

