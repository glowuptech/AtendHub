import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { afterLoginPath } from "@/features/auth/navigation";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next");
  const isPasswordSetup = afterLoginPath(next) === "/definir-senha";

  if (!code) {
    const destination = isPasswordSetup ? "/definir-senha?convite=invalido" : afterLoginPath(next);
    return NextResponse.redirect(new URL(destination, url.origin));
  }

  const { error } = await (await createClient()).auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(new URL(isPasswordSetup ? "/definir-senha?convite=invalido" : "/login", url.origin));
  }

  return NextResponse.redirect(new URL(afterLoginPath(next), url.origin));
}
