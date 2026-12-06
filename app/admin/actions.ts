"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  ADMIN_COOKIE,
  passwordMatches,
  requireAdmin,
  sessionToken,
} from "../../lib/adminAuth";
import { deleteEntries, deleteOldVersions } from "../../lib/ogAdmin";

export async function login(formData: FormData) {
  if (!passwordMatches(String(formData.get("password") ?? ""))) {
    redirect("/admin?error=1");
  }

  (await cookies()).set(ADMIN_COOKIE, sessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/admin",
    maxAge: 60 * 60 * 24 * 7,
  });
  redirect("/admin");
}

export async function logout() {
  (await cookies()).delete({ name: ADMIN_COOKIE, path: "/admin" });
  redirect("/admin");
}

export async function deleteEntry(key: string) {
  await requireAdmin();
  await deleteEntries([key]);
  revalidatePath("/admin");
}

export async function purgeAll() {
  await requireAdmin();
  await deleteEntries();
  revalidatePath("/admin");
}

export async function purgeOldVersions() {
  await requireAdmin();
  await deleteOldVersions();
  revalidatePath("/admin");
}
