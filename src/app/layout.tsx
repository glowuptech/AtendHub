import "@/features/paid-media/workspace.css";
import type { Metadata } from "next";
import "./globals.css";
import "@/features/paid-media/v14.css";
export const metadata: Metadata = {
  title: {
    default: "Atend&Hub · Gestão de atendimento",
    template: "%s · Atend&Hub",
  },
  description: "Gestão de atendimento e relacionamento.",
  robots: { index: false, follow: false },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
