import type { Metadata } from "next";
import { ThemeBackgroundLayer } from "@/components/theme-background-layer";
import "./globals.css";

export const metadata: Metadata = {
  title: "Dara Tecnologia | Cursos",
  description: "Sistema de cursos gerados por inteligência artificial."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <ThemeBackgroundLayer />
        <main className="relative z-10 min-h-screen w-full px-4 py-8 sm:px-6 lg:px-8">{children}</main>
      </body>
    </html>
  );
}
