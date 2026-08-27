"use server";

import { createHash, randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { hashPassword, validatePasswordStrength, verifyPassword } from "@/lib/password";
import { createSession, destroySession, getSessionUser } from "@/lib/session";
import { recordAudit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { type FormState, formValues } from "@/lib/forms";
import {
  firstError,
  forgotPasswordSchema,
  loginSchema,
  registerOrganizationSchema,
  resetPasswordSchema,
} from "@/lib/validation";

/** Default scaffolding every new organization starts with. */
const DEFAULT_DEPARTMENTS = [
  { name: "Administration", description: "Central administration and office management" },
  { name: "Finance", description: "Budgets, payments and financial control" },
  { name: "Human Resources", description: "Recruitment, leave and staff welfare" },
  { name: "Procurement", description: "Purchasing and vendor management" },
  { name: "Information Technology", description: "Systems, infrastructure and support" },
];

const DEFAULT_CATEGORIES = [
  { name: "Administrative", description: "General administrative matters" },
  { name: "Financial", description: "Budget, expenditure and payment matters" },
  { name: "Procurement", description: "Purchase requests and vendor matters" },
  { name: "HR", description: "Staffing, leave and personnel matters" },
  { name: "Academic", description: "Teaching, curriculum and academic affairs" },
  { name: "Technical", description: "Technical and infrastructure matters" },
  { name: "General", description: "Anything that does not fit another category" },
];

const DEFAULT_TEMPLATES = [
  {
    name: "Purchase Request",
    description: "Employee → Department Head → Finance → Director",
    steps: [
      { label: "Department Head", stepType: "APPROVAL" as const },
      { label: "Finance", stepType: "APPROVAL" as const },
      { label: "Director", stepType: "APPROVAL" as const },
    ],
  },
  {
    name: "Leave Request",
    description: "Employee → Line Manager → HR",
    steps: [
      { label: "Line Manager", stepType: "APPROVAL" as const },
      { label: "HR", stepType: "APPROVAL" as const },
    ],
  },
  {
    name: "Procurement Request",
    description: "Requester → Department Head → Procurement → Finance → Director",
    steps: [
      { label: "Department Head", stepType: "APPROVAL" as const },
      { label: "Procurement", stepType: "REVIEW" as const },
      { label: "Finance", stepType: "APPROVAL" as const },
      { label: "Director", stepType: "APPROVAL" as const },
    ],
  },
];

// ------------------------------------------------------------------ register

export async function registerOrganizationAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData, [
    "organizationName",
    "slug",
    "contactEmail",
    "contactPhone",
    "address",
    "adminName",
    "adminEmail",
    "adminDesignation",
  ]);

  const parsed = registerOrganizationSchema.safeParse({
    organizationName: formData.get("organizationName"),
    slug: formData.get("slug"),
    contactEmail: formData.get("contactEmail") ?? "",
    contactPhone: formData.get("contactPhone") ?? "",
    address: formData.get("address") ?? "",
    adminName: formData.get("adminName"),
    adminEmail: formData.get("adminEmail"),
    adminDesignation: formData.get("adminDesignation") ?? "",
    password: formData.get("password"),
  });

  if (!parsed.success) return { error: firstError(parsed.error), values };

  const input = parsed.data;

  const strength = validatePasswordStrength(input.password);
  if (strength) return { error: strength, values };

  if (formData.get("password") !== formData.get("confirmPassword")) {
    return { error: "The two passwords do not match.", values };
  }

  const [slugTaken, emailTaken] = await Promise.all([
    prisma.organization.findUnique({ where: { slug: input.slug }, select: { id: true } }),
    prisma.user.findUnique({ where: { email: input.adminEmail }, select: { id: true } }),
  ]);
  if (slugTaken) return { error: "That organization identifier is already in use.", values };
  if (emailTaken) return { error: "An account with that email already exists.", values };

  const passwordHash = await hashPassword(input.password);

  const created = await prisma.$transaction(async (tx) => {
    const organization = await tx.organization.create({
      data: {
        name: input.organizationName,
        slug: input.slug,
        contactEmail: input.contactEmail || null,
        contactPhone: input.contactPhone || null,
        address: input.address || null,
      },
    });

    await tx.department.createMany({
      data: DEFAULT_DEPARTMENTS.map((d) => ({ ...d, organizationId: organization.id })),
    });
    await tx.memoCategory.createMany({
      data: DEFAULT_CATEGORIES.map((c) => ({ ...c, organizationId: organization.id })),
    });

    for (const template of DEFAULT_TEMPLATES) {
      await tx.workflowTemplate.create({
        data: {
          organizationId: organization.id,
          name: template.name,
          description: template.description,
          steps: {
            create: template.steps.map((s, index) => ({
              position: index,
              label: s.label,
              stepType: s.stepType,
            })),
          },
        },
      });
    }

    const adminDepartment = await tx.department.findFirst({
      where: { organizationId: organization.id, name: "Administration" },
      select: { id: true },
    });

    const user = await tx.user.create({
      data: {
        organizationId: organization.id,
        email: input.adminEmail,
        passwordHash,
        name: input.adminName,
        designation: input.adminDesignation || "Organization Administrator",
        departmentId: adminDepartment?.id ?? null,
        role: "ORG_ADMIN",
      },
    });

    return { organization, user };
  });

  await recordAudit({
    eventType: "ORGANIZATION_CREATED",
    description: `Organization "${created.organization.name}" (${created.organization.slug}) registered`,
    organizationId: created.organization.id,
    userId: created.user.id,
    entityType: "Organization",
    entityId: created.organization.id,
  });
  await recordAudit({
    eventType: "USER_CREATED",
    description: `Administrator account created for ${created.user.email}`,
    organizationId: created.organization.id,
    userId: created.user.id,
    entityType: "User",
    entityId: created.user.id,
  });

  await createSession(created.user.id);
  redirect("/dashboard");
}

// --------------------------------------------------------------------- login

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["email"]);

  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: firstError(parsed.error), values };

  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({
    where: { email },
    include: { organization: { select: { id: true, isActive: true, name: true } } },
  });

  // One message for every failure mode. Saying "no such user" or "wrong
  // password" would let an attacker enumerate valid accounts, and saying
  // "deactivated" would confirm the address exists (spec section 21.13).
  const genericFailure: FormState = {
    error: "Incorrect email or password.",
    values,
  };

  if (!user) {
    // Spend comparable time on a miss so response timing does not reveal
    // whether the address is registered.
    await verifyPassword(password, "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAA");
    await recordAudit({
      eventType: "USER_LOGIN_FAILED",
      description: `Failed sign-in for unknown address ${email}`,
    });
    return genericFailure;
  }

  const passwordOk = await verifyPassword(password, user.passwordHash);
  if (!passwordOk || !user.isActive || !user.organization.isActive) {
    await recordAudit({
      eventType: "USER_LOGIN_FAILED",
      description: !passwordOk
        ? `Failed sign-in for ${email}: incorrect password`
        : `Failed sign-in for ${email}: account or organization is deactivated`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "User",
      entityId: user.id,
    });
    return genericFailure;
  }

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user.id);
  await recordAudit({
    eventType: "USER_LOGIN",
    description: `${user.name} signed in`,
    organizationId: user.organizationId,
    userId: user.id,
    entityType: "User",
    entityId: user.id,
  });

  redirect("/dashboard");
}

// -------------------------------------------------------------------- logout

export async function logoutAction(): Promise<void> {
  const user = await getSessionUser();
  if (user) {
    await recordAudit({
      eventType: "USER_LOGOUT",
      description: `${user.name} signed out`,
      organizationId: user.organizationId,
      userId: user.id,
      entityType: "User",
      entityId: user.id,
    });
  }
  await destroySession();
  redirect("/login");
}

// ------------------------------------------------------------ password reset

/**
 * Self-service reset without an outbound mail provider.
 *
 * The system generates a single-use token and delivers the reset link to the
 * organization's administrators through their in-app notifications, who hand it
 * to the user through a channel they already trust. The person who submitted
 * the form is never shown the token, so the flow cannot be used to take over
 * somebody else's account. The response is identical whether or not the address
 * exists, so the form cannot be used to discover registered addresses.
 */
export async function forgotPasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = forgotPasswordSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { error: firstError(parsed.error) };

  const neutral: FormState = {
    success:
      "If that address belongs to an account, a reset link has been sent to your organization's administrators. Please contact them to receive it.",
  };

  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email },
    select: { id: true, name: true, email: true, isActive: true, organizationId: true },
  });
  if (!user || !user.isActive) return neutral;

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");

  await prisma.passwordResetToken.create({
    data: {
      tokenHash,
      userId: user.id,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000), // one hour
    },
  });

  const admins = await prisma.user.findMany({
    where: { organizationId: user.organizationId, role: "ORG_ADMIN", isActive: true },
    select: { id: true },
  });

  const base = process.env.APP_URL?.replace(/\/$/, "") || "";
  await notify({
    organizationId: user.organizationId,
    userIds: admins.map((a) => a.id),
    type: "ACTION_REQUIRED",
    title: `Password reset requested by ${user.name}`,
    message: `Give this single-use link to ${user.email}. It expires in one hour: ${base}/reset-password?token=${token}`,
  });

  await recordAudit({
    eventType: "PASSWORD_RESET_REQUESTED",
    description: `Password reset requested for ${user.email}`,
    organizationId: user.organizationId,
    userId: user.id,
    entityType: "User",
    entityId: user.id,
  });

  return neutral;
}

export async function resetPasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = resetPasswordSchema.safeParse({
    token: formData.get("token"),
    newPassword: formData.get("newPassword"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };

  if (formData.get("newPassword") !== formData.get("confirmPassword")) {
    return { error: "The two passwords do not match." };
  }

  const strength = validatePasswordStrength(parsed.data.newPassword);
  if (strength) return { error: strength };

  const tokenHash = createHash("sha256").update(parsed.data.token).digest("hex");
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: { user: { select: { id: true, email: true, name: true, organizationId: true } } },
  });

  if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
    return { error: "That reset link is invalid or has expired. Please request a new one." };
  }

  const passwordHash = await hashPassword(parsed.data.newPassword);

  await prisma.$transaction([
    prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
    prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
    // Any other session opened with the old password is invalidated.
    prisma.session.deleteMany({ where: { userId: record.userId } }),
  ]);

  await recordAudit({
    eventType: "PASSWORD_RESET_COMPLETED",
    description: `Password reset completed for ${record.user.email}`,
    organizationId: record.user.organizationId,
    userId: record.user.id,
    entityType: "User",
    entityId: record.user.id,
  });

  return { success: "Your password has been reset. You can sign in now." };
}
