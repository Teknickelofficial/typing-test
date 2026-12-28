import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Newsreader } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { IS_STATIC_EXPORT, withBasePath } from "@/lib/site-path";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  style: ["normal", "italic"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

const SITE_DESCRIPTION = IS_STATIC_EXPORT
  ? "Open a public-domain excerpt, then practise typing it on a customisable 3D mechanical keyboard with sound. Timed 15, 30, 60 second and free tests measure net WPM, raw WPM and accuracy, and the Keyboard Builder lets you design your own board."
  : "Paste an article link or open a public-domain excerpt, then practise typing it on a customisable 3D mechanical keyboard with sound. Timed 15, 30, 60 second and free tests measure net WPM, raw WPM and accuracy, and the Keyboard Builder lets you design your own board.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Typewright — Typing practice on a 3D keyboard you can build",
    template: "%s · Typewright",
  },
  description: SITE_DESCRIPTION,
  applicationName: "Typewright",
  // Served from public/ so it works for static exports too. Unlike metadata
  // images, this URL is not resolved against metadataBase or basePath.
  manifest: withBasePath("/manifest.webmanifest"),
  keywords: [
    "typing test",
    "typing practice",
    "WPM test",
    "accuracy test",
    "type an article",
    "public domain books",
    "keyboard sounds",
    "3D keyboard",
    "keyboard builder",
    "mechanical keyboard",
    "custom keyboard",
  ],
  openGraph: {
    type: "website",
    siteName: "Typewright",
    title: "Typewright — Typing practice on a 3D keyboard you can build",
    description: SITE_DESCRIPTION,
    images: [
      {
        // Next.js already prefixes metadata URLs with `basePath` on Pages.
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "Typewright — Read it. Type it. Turn any page into typing practice.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Typewright — Typing practice on a 3D keyboard you can build",
    description: SITE_DESCRIPTION,
    images: ["/og.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#efe8dc",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${newsreader.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <TooltipProvider delay={300}>
          {children}
          <Toaster position="bottom-center" />
        </TooltipProvider>
      </body>
    </html>
  );
}
