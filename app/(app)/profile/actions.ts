"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { AuthorizationError, requireUserStrict } from "@/lib/auth";
import { hashPassword, validatePasswordStrength, verifyPassword } from "@/lib/password";
import { createSession, destroyAllSessionsForUser } from "@/lib/session";
import { recordAudit } from "@/lib/audit";
import { type FormState, formValues } from "@/lib/forms";
import { changePasswordSchema, firstError, profileSchema } from "@/lib/validation";

export async function updateProfileAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData, ["name", "designation"]);

  try {
    const user = await requireUserStrict();

    const parsed = profileSchema.safeParse({
      name: formData.get("name"),
      designation: formData.get("designation") ?? "",
    });
    if (!parsed.success) return { error: firstError(parsed.error), values };

    await prisma.user.update({
      where: { id: user.id },
      data: {
        name: parsed.data.name,
        designation: parsed.data.designation || null,
      },
    });

    await recordAudit({
      eventType: "USER_UPDATED",
      description: `${user.name} updated their profile`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "User",
      entityId: user.id,
    });
  } catch (error) {
    if (error instanceof AuthorizationError) return { error: error.message, values };
    console.error("[profile]", error);
    return { error: "Could not save your profile. Please try again.", values };
  }

  revalidatePath("/profile");
  return { success: "Profile updated." };
}

/**
 * Changing a password ends every session, including this one, and then opens a
 * fresh session for the browser that made the change. Anyone who had the old
 * password is signed out.
 */
export async function changePasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const user = await requireUserStrict();

    const parsed = changePasswordSchema.safeParse({
      currentPassword: formData.get("currentPassword"),
      newPassword: formData.get("newPassword"),
    });
    if (!parsed.success) return { error: firstError(parsed.error) };

    if (formData.get("newPassword") !== formData.get("confirmPassword")) {
      return { error: "The two new passwords do not match." };
    }

    const strength = validatePasswordStrength(parsed.data.newPassword);
    if (strength) return { error: strength };

    const record = await prisma.user.findUnique({
      where: { id: user.id },
      select: { passwordHash: true },
    });
    if (!record) return { error: "Could not verify your account." };

    const ok = await verifyPassword(parsed.data.currentPassword, record.passwordHash);
    if (!ok) return { error: "Your current password is incorrect." };

    if (parsed.data.currentPassword === parsed.data.newPassword) {
      return { error: "The new password must be different from the current one." };
    }

    const passwordHash = await hashPassword(parsed.data.newPassword);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });

    await destroyAllSessionsForUser(user.id);
    await createSession(user.id);

    await recordAudit({
      eventType: "PASSWORD_CHANGED",
      description: `${user.name} changed their password`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "User",
      entityId: user.id,
    });
  } catch (error) {
    if (error instanceof AuthorizationError) return { error: error.message };
    console.error("[password]", error);
    return { error: "Could not change your password. Please try again." };
  }

  revalidatePath("/profile");
  return { success: "Password changed. Other devices have been signed out." };
}
