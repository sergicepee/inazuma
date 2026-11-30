import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Inazuma Eleven · Ultimate Collection",
  description:
    "Forma tu equipo y colecciona jugadores y técnicas del universo Inazuma Eleven.",
  applicationName: "Inazuma Eleven · Ultimate Collection",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0755b8",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
