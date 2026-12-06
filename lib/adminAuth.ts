import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE = "kalai_admin";

export const adminEnabled = Boolean(process.env.ADMIN_PASSWORD);

const sha256 = (value: string) => createHash("sha256").update(value).digest();

// The cookie holds a hash derived from the password, never the password itself.
export const sessionToken = () =>
  sha256(`kalai-admin:${process.env.ADMIN_PASSWORD}`).toString("hex");

export function passwordMatches(input: string) {
  if (!adminEnabled) return false;
  return timingSafeEqual(sha256(input), sha256(process.env.ADMIN_PASSWORD!));
}

export async function isAdmin() {
  if (!adminEnabled) return false;
  const value = (await cookies()).get(ADMIN_COOKIE)?.value ?? "";
  return timingSafeEqual(sha256(value), sha256(sessionToken()));
}

export async function requireAdmin() {
  if (!(await isAdmin())) throw new Error("Unauthorized");
}
