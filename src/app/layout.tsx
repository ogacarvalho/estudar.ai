import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Course Generator MVP",
  description: "MVP local para geração de cursos com IA"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <main className="mx-auto min-h-screen w-full max-w-5xl px-4 py-10">{children}</main>
      </body>
    </html>
  );
}
