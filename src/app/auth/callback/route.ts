import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { afterLoginPath } from "@/features/auth/navigation";
import { passwordRecoveryTicketMaxAge, verifyPasswordRecoveryTicket } from "@/lib/auth/password-recovery-ticket";

const PASSWORD_RECOVERY_COOKIE = "atendhub-password-recovery";
const PASSWORD_RECOVERY_COOKIE_PATH = "/api/team/first-access";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next");
  const destination = afterLoginPath(next);
  const destinationUrl = new URL(destination, url.origin);
  const isPasswordSetup = destinationUrl.pathname === "/definir-senha";
  const recoveryTicket = destinationUrl.searchParams.get("ticket");
  const isPasswordRecovery = destinationUrl.searchParams.get("modo") === "recuperacao";

  if (!code) {
    const invalidDestination = isPasswordSetup ? "/definir-senha?convite=invalido" : destination;
    return NextResponse.redirect(new URL(invalidDestination, url.origin));
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(new URL(isPasswordSetup ? "/definir-senha?convite=invalido" : "/login", url.origin));
  }

  const cleanDestination = new URL(destinationUrl);
  cleanDestination.searchParams.delete("ticket");
  const response = NextResponse.redirect(cleanDestination);
  if (isPasswordRecovery) {
    const { data: { user } } = await supabase.auth.getUser();
    if (user && verifyPasswordRecoveryTicket(recoveryTicket, user.id) && recoveryTicket) {
      response.cookies.set(PASSWORD_RECOVERY_COOKIE, recoveryTicket, {
        path: PASSWORD_RECOVERY_COOKIE_PATH,
        maxAge: passwordRecoveryTicketMaxAge(recoveryTicket),
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
      });
    }
  }
  return response;
}
