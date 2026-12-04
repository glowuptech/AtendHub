import { createHmac, timingSafeEqual } from "node:crypto";

const TICKET_TTL_SECONDS = 15 * 60;

function signingSecret() {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("A configuração de autenticação está incompleta.");
  return secret;
}

function signature(payload: string) {
  return createHmac("sha256", signingSecret()).update(payload).digest("base64url");
}

export function createPasswordRecoveryTicket(userId: string) {
  const payload = Buffer.from(JSON.stringify({ userId, expiresAt: Math.floor(Date.now() / 1000) + TICKET_TTL_SECONDS })).toString("base64url");
  return `${payload}.${signature(payload)}`;
}

export function verifyPasswordRecoveryTicket(ticket: string | null | undefined, userId: string) {
  if (!ticket) return false;
  const [payload, providedSignature, extra] = ticket.split(".");
  if (!payload || !providedSignature || extra) return false;
  let expectedSignature: string;
  try {
    expectedSignature = signature(payload);
  } catch {
    return false;
  }
  const provided = Buffer.from(providedSignature);
  const expected = Buffer.from(expectedSignature);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return false;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { userId?: unknown; expiresAt?: unknown };
    return claims.userId === userId && typeof claims.expiresAt === "number" && claims.expiresAt > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export function passwordRecoveryTicketMaxAge(ticket: string) {
  const [payload] = ticket.split(".");
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { expiresAt?: unknown };
    return typeof claims.expiresAt === "number" ? Math.max(0, claims.expiresAt - Math.floor(Date.now() / 1000)) : 0;
  } catch {
    return 0;
  }
}
