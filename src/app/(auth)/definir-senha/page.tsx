import type { Metadata } from "next";
import { SetPasswordPage } from "@/features/auth/set-password";

export const metadata: Metadata = {
  title: "Definir senha | Atend&Hub",
  description: "Conclua seu primeiro acesso ao painel Atend&Hub.",
};

export default function Page() {
  return <SetPasswordPage />;
}
