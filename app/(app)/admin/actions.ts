"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { AuthorizationError, requireOrgAdminStrict } from "@/lib/auth";
import { hashPassword, validatePasswordStrength } from "@/lib/password";
import { destroyAllSessionsForUser } from "@/lib/session";
import { recordAudit } from "@/lib/audit";
import { type FormState, formValues } from "@/lib/forms";
import {
  categorySchema,
  createUserSchema,
  departmentSchema,
  firstError,
  optionalId,
  organizationSchema,
  templateSchema,
  updateUserSchema,
} from "@/lib/validation";

/**
 * Organization administration.
 *
 * Every action starts with requireOrgAdminStrict, and every database write is
 * additionally scoped to the administrator's own organizationId — so even an
 * administrator cannot reach another tenant's records by supplying a foreign
 * id (spec sections 2.1 and 21.4).
 */

function adminError(error: unknown, values?: Record<string, string>): FormState {
  if (error instanceof AuthorizationError) return { error: error.message, values };
  // Unique-constraint violations are the common case worth naming.
  if (typeof error === "object" && error && "code" in error && error.code === "P2002") {
    return { error: "That name is already in use in your organization.", values };
  }
  console.error("[admin action]", error);
  return { error: "Something went wrong. Please try again.", values };
}

// ------------------------------------------------------------- organization

export async function updateOrganizationAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData, ["name", "contactEmail", "contactPhone", "address"]);

  try {
    const user = await requireOrgAdminStrict();

    const parsed = organizationSchema.safeParse({
      name: formData.get("name"),
      contactEmail: formData.get("contactEmail") ?? "",
      contactPhone: formData.get("contactPhone") ?? "",
      address: formData.get("address") ?? "",
    });
    if (!parsed.success) return { error: firstError(parsed.error), values };

    await prisma.organization.update({
      where: { id: user.organizationId },
      data: {
        name: parsed.data.name,
        contactEmail: parsed.data.contactEmail || null,
        contactPhone: parsed.data.contactPhone || null,
        address: parsed.data.address || null,
      },
    });

    await recordAudit({
      eventType: "ORGANIZATION_UPDATED",
      description: `Organization details updated by ${user.name}`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "Organization",
      entityId: user.organizationId,
    });
  } catch (error) {
    return adminError(error, values);
  }

  revalidatePath("/admin");
  return { success: "Organization details saved." };
}

const LOGO_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const MAX_LOGO_BYTES = 1024 * 1024;

export async function uploadLogoAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const user = await requireOrgAdminStrict();
    const file = formData.get("logo");

    if (!(file instanceof File) || file.size === 0) return { error: "Choose an image file." };
    if (!LOGO_TYPES.has(file.type)) return { error: "The logo must be a PNG, JPEG, WebP or GIF." };
    if (file.size > MAX_LOGO_BYTES) return { error: "The logo must be 1 MB or smaller." };

    const bytes = Buffer.from(await file.arrayBuffer());
    await prisma.organization.update({
      where: { id: user.organizationId },
      data: { logoData: bytes, logoMime: file.type },
    });

    await recordAudit({
      eventType: "ORGANIZATION_UPDATED",
      description: `Organization logo updated by ${user.name}`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "Organization",
      entityId: user.organizationId,
    });
  } catch (error) {
    return adminError(error);
  }

  revalidatePath("/admin");
  return { success: "Logo updated." };
}

// --------------------------------------------------------------- department

export async function saveDepartmentAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData, ["name", "description"]);

  try {
    const user = await requireOrgAdminStrict();
    const departmentId = optionalId(formData.get("departmentId"));

    const parsed = departmentSchema.safeParse({
      name: formData.get("name"),
      description: formData.get("description") ?? "",
    });
    if (!parsed.success) return { error: firstError(parsed.error), values };

    if (departmentId) {
      const updated = await prisma.department.updateMany({
        where: { id: departmentId, organizationId: user.organizationId },
        data: { name: parsed.data.name, description: parsed.data.description || null },
      });
      if (updated.count === 0) throw new AuthorizationError("That department does not exist.");

      await recordAudit({
        eventType: "DEPARTMENT_UPDATED",
        description: `Department renamed to "${parsed.data.name}"`,
        organizationId: user.organizationId,
        userId: user.id,
        entityType: "Department",
        entityId: departmentId,
      });
    } else {
      const created = await prisma.department.create({
        data: {
          organizationId: user.organizationId,
          name: parsed.data.name,
          description: parsed.data.description || null,
        },
      });

      await recordAudit({
        eventType: "DEPARTMENT_CREATED",
        description: `Department "${created.name}" created`,
        organizationId: user.organizationId,
        userId: user.id,
        entityType: "Department",
        entityId: created.id,
      });
    }
  } catch (error) {
    return adminError(error, values);
  }

  revalidatePath("/admin/departments");
  return { success: "Department saved." };
}

/**
 * Deactivating a department leaves every historical memo untouched
 * (spec section 13); it only stops the department being chosen from now on.
 */
export async function toggleDepartmentAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const user = await requireOrgAdminStrict();
    const id = String(formData.get("departmentId") ?? "");

    const department = await prisma.department.findFirst({
      where: { id, organizationId: user.organizationId },
      select: { id: true, name: true, isActive: true },
    });
    if (!department) throw new AuthorizationError("That department does not exist.");

    await prisma.department.update({
      where: { id: department.id },
      data: { isActive: !department.isActive },
    });

    await recordAudit({
      eventType: "DEPARTMENT_UPDATED",
      description: `Department "${department.name}" ${department.isActive ? "deactivated" : "reactivated"}`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "Department",
      entityId: department.id,
    });
  } catch (error) {
    return adminError(error);
  }

  revalidatePath("/admin/departments");
  return { success: "Department updated." };
}

// ----------------------------------------------------------------- category

export async function saveCategoryAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData, ["name", "description"]);

  try {
    const user = await requireOrgAdminStrict();
    const categoryId = optionalId(formData.get("categoryId"));

    const parsed = categorySchema.safeParse({
      name: formData.get("name"),
      description: formData.get("description") ?? "",
    });
    if (!parsed.success) return { error: firstError(parsed.error), values };

    if (categoryId) {
      const updated = await prisma.memoCategory.updateMany({
        where: { id: categoryId, organizationId: user.organizationId },
        data: { name: parsed.data.name, description: parsed.data.description || null },
      });
      if (updated.count === 0) throw new AuthorizationError("That category does not exist.");
    } else {
      await prisma.memoCategory.create({
        data: {
          organizationId: user.organizationId,
          name: parsed.data.name,
          description: parsed.data.description || null,
        },
      });
    }

    await recordAudit({
      eventType: categoryId ? "CATEGORY_UPDATED" : "CATEGORY_CREATED",
      description: `Memo category "${parsed.data.name}" ${categoryId ? "updated" : "created"}`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "MemoCategory",
      entityId: categoryId ?? null,
    });
  } catch (error) {
    return adminError(error, values);
  }

  revalidatePath("/admin/categories");
  return { success: "Category saved." };
}

export async function toggleCategoryAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const user = await requireOrgAdminStrict();
    const id = String(formData.get("categoryId") ?? "");

    const category = await prisma.memoCategory.findFirst({
      where: { id, organizationId: user.organizationId },
      select: { id: true, name: true, isActive: true },
    });
    if (!category) throw new AuthorizationError("That category does not exist.");

    await prisma.memoCategory.update({
      where: { id: category.id },
      data: { isActive: !category.isActive },
    });

    await recordAudit({
      eventType: "CATEGORY_UPDATED",
      description: `Category "${category.name}" ${category.isActive ? "deactivated" : "reactivated"}`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "MemoCategory",
      entityId: category.id,
    });
  } catch (error) {
    return adminError(error);
  }

  revalidatePath("/admin/categories");
  return { success: "Category updated." };
}

// --------------------------------------------------------------------- users

export async function createUserAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["name", "email", "designation", "departmentId", "role"]);

  try {
    const user = await requireOrgAdminStrict();

    const parsed = createUserSchema.safeParse({
      name: formData.get("name"),
      email: formData.get("email"),
      designation: formData.get("designation") ?? "",
      departmentId: optionalId(formData.get("departmentId")),
      role: formData.get("role") ?? "USER",
      password: formData.get("password"),
    });
    if (!parsed.success) return { error: firstError(parsed.error), values };

    const strength = validatePasswordStrength(parsed.data.password);
    if (strength) return { error: strength, values };

    const taken = await prisma.user.findUnique({
      where: { email: parsed.data.email },
      select: { id: true },
    });
    if (taken) return { error: "An account with that email already exists.", values };

    if (parsed.data.departmentId) {
      const department = await prisma.department.findFirst({
        where: { id: parsed.data.departmentId, organizationId: user.organizationId },
        select: { id: true },
      });
      if (!department) return { error: "That department does not exist.", values };
    }

    const created = await prisma.user.create({
      data: {
        organizationId: user.organizationId,
        email: parsed.data.email,
        passwordHash: await hashPassword(parsed.data.password),
        name: parsed.data.name,
        designation: parsed.data.designation || null,
        departmentId: parsed.data.departmentId ?? null,
        role: parsed.data.role,
      },
    });

    await recordAudit({
      eventType: "USER_CREATED",
      description: `${user.name} created the account ${created.email} (${created.role})`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "User",
      entityId: created.id,
    });
  } catch (error) {
    return adminError(error, values);
  }

  revalidatePath("/admin/users");
  return { success: "User created. Share the temporary password with them privately." };
}

export async function updateUserAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const admin = await requireOrgAdminStrict();

    const parsed = updateUserSchema.safeParse({
      userId: formData.get("userId"),
      name: formData.get("name"),
      designation: formData.get("designation") ?? "",
      departmentId: optionalId(formData.get("departmentId")),
      role: formData.get("role") ?? "USER",
    });
    if (!parsed.success) return { error: firstError(parsed.error) };

    const target = await prisma.user.findFirst({
      where: { id: parsed.data.userId, organizationId: admin.organizationId },
      select: { id: true, email: true, role: true },
    });
    if (!target) throw new AuthorizationError("That user is not part of your organization.");

    // Refuse to remove the last administrator, which would lock the tenant out
    // of its own administration screens.
    if (target.role === "ORG_ADMIN" && parsed.data.role !== "ORG_ADMIN") {
      const admins = await prisma.user.count({
        where: { organizationId: admin.organizationId, role: "ORG_ADMIN", isActive: true },
      });
      if (admins <= 1) {
        return { error: "This is the only administrator. Promote someone else first." };
      }
    }

    await prisma.user.update({
      where: { id: target.id },
      data: {
        name: parsed.data.name,
        designation: parsed.data.designation || null,
        departmentId: parsed.data.departmentId ?? null,
        role: parsed.data.role,
      },
    });

    await recordAudit({
      eventType: "USER_UPDATED",
      description: `${admin.name} updated the account ${target.email}`,
      organizationId: admin.organizationId,
      userId: admin.id,
      entityType: "User",
      entityId: target.id,
    });
  } catch (error) {
    return adminError(error);
  }

  revalidatePath("/admin/users");
  return { success: "User updated." };
}

export async function toggleUserActiveAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const admin = await requireOrgAdminStrict();
    const id = String(formData.get("userId") ?? "");

    if (id === admin.id) return { error: "You cannot deactivate your own account." };

    const target = await prisma.user.findFirst({
      where: { id, organizationId: admin.organizationId },
      select: { id: true, email: true, name: true, isActive: true, role: true },
    });
    if (!target) throw new AuthorizationError("That user is not part of your organization.");

    if (target.isActive && target.role === "ORG_ADMIN") {
      const admins = await prisma.user.count({
        where: { organizationId: admin.organizationId, role: "ORG_ADMIN", isActive: true },
      });
      if (admins <= 1) {
        return { error: "This is the only active administrator and cannot be deactivated." };
      }
    }

    await prisma.user.update({
      where: { id: target.id },
      data: { isActive: !target.isActive },
    });

    // Deactivation takes effect at once rather than when the session expires.
    if (target.isActive) await destroyAllSessionsForUser(target.id);

    await recordAudit({
      eventType: target.isActive ? "USER_DEACTIVATED" : "USER_ACTIVATED",
      description: `${admin.name} ${target.isActive ? "deactivated" : "reactivated"} ${target.email}`,
      organizationId: admin.organizationId,
      userId: admin.id,
      entityType: "User",
      entityId: target.id,
    });
  } catch (error) {
    return adminError(error);
  }

  revalidatePath("/admin/users");
  return { success: "User updated." };
}

export async function resetUserPasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const admin = await requireOrgAdminStrict();
    const id = String(formData.get("userId") ?? "");
    const newPassword = String(formData.get("newPassword") ?? "");

    const strength = validatePasswordStrength(newPassword);
    if (strength) return { error: strength };

    const target = await prisma.user.findFirst({
      where: { id, organizationId: admin.organizationId },
      select: { id: true, email: true },
    });
    if (!target) throw new AuthorizationError("That user is not part of your organization.");

    await prisma.user.update({
      where: { id: target.id },
      data: { passwordHash: await hashPassword(newPassword) },
    });
    await destroyAllSessionsForUser(target.id);

    await recordAudit({
      eventType: "PASSWORD_RESET_COMPLETED",
      description: `${admin.name} reset the password for ${target.email}`,
      organizationId: admin.organizationId,
      userId: admin.id,
      entityType: "User",
      entityId: target.id,
    });
  } catch (error) {
    return adminError(error);
  }

  revalidatePath("/admin/users");
  return { success: "Password reset. Give the new password to the user privately." };
}

// ---------------------------------------------------------------- templates

export async function saveTemplateAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const user = await requireOrgAdminStrict();
    const templateId = optionalId(formData.get("templateId"));

    let steps: unknown;
    try {
      steps = JSON.parse(String(formData.get("steps") ?? "[]"));
    } catch {
      return { error: "The step list could not be read. Please rebuild it." };
    }

    const parsed = templateSchema.safeParse({
      name: formData.get("name"),
      description: formData.get("description") ?? "",
      steps,
    });
    if (!parsed.success) return { error: firstError(parsed.error) };

    if (templateId) {
      const owned = await prisma.workflowTemplate.findFirst({
        where: { id: templateId, organizationId: user.organizationId },
        select: { id: true },
      });
      if (!owned) throw new AuthorizationError("That template does not exist.");

      await prisma.$transaction([
        prisma.workflowTemplateStep.deleteMany({ where: { templateId: owned.id } }),
        prisma.workflowTemplate.update({
          where: { id: owned.id },
          data: {
            name: parsed.data.name,
            description: parsed.data.description || null,
            steps: {
              create: parsed.data.steps.map((s, index) => ({
                position: index,
                label: s.label,
                stepType: s.stepType,
              })),
            },
          },
        }),
      ]);
    } else {
      await prisma.workflowTemplate.create({
        data: {
          organizationId: user.organizationId,
          name: parsed.data.name,
          description: parsed.data.description || null,
          steps: {
            create: parsed.data.steps.map((s, index) => ({
              position: index,
              label: s.label,
              stepType: s.stepType,
            })),
          },
        },
      });
    }

    await recordAudit({
      eventType: templateId ? "TEMPLATE_UPDATED" : "TEMPLATE_CREATED",
      description: `Workflow template "${parsed.data.name}" ${templateId ? "updated" : "created"}`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "WorkflowTemplate",
      entityId: templateId ?? null,
    });
  } catch (error) {
    return adminError(error);
  }

  revalidatePath("/admin/templates");
  return { success: "Template saved." };
}

export async function toggleTemplateAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const user = await requireOrgAdminStrict();
    const id = String(formData.get("templateId") ?? "");

    const template = await prisma.workflowTemplate.findFirst({
      where: { id, organizationId: user.organizationId },
      select: { id: true, name: true, isActive: true },
    });
    if (!template) throw new AuthorizationError("That template does not exist.");

    await prisma.workflowTemplate.update({
      where: { id: template.id },
      data: { isActive: !template.isActive },
    });

    await recordAudit({
      eventType: "TEMPLATE_UPDATED",
      description: `Template "${template.name}" ${template.isActive ? "deactivated" : "reactivated"}`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "WorkflowTemplate",
      entityId: template.id,
    });
  } catch (error) {
    return adminError(error);
  }

  revalidatePath("/admin/templates");
  return { success: "Template updated." };
}
