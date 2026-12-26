import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Typewright — Turn any page into typing practice",
    short_name: "Typewright",
    description:
      "Type a public-domain excerpt or any article link on a warm virtual keyboard. Timed tests measure net WPM, raw WPM and accuracy.",
    start_url: "/",
    display: "standalone",
    background_color: "#efe8dc",
    theme_color: "#7c2d2a",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
