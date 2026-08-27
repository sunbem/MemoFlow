import { z } from "zod";

/**
 * Input validation (spec section 21.9). Every server action parses its raw
 * FormData through one of these schemas before touching the database, so
 * length limits, enum membership and required fields are enforced server-side
 * regardless of what the browser sent.
 */

const trimmed = (max: number) => z.string().trim().max(max);
const requiredText = (label: string, max: number) =>
  trimmed(max).min(1, `${label} is required.`);

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(254)
  .email("Enter a valid email address.");

export const registerOrganizationSchema = z.object({
  organizationName: requiredText("Organization name", 120),
  slug: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "Identifier must be at least 2 characters.")
    .max(10, "Identifier must be at most 10 characters.")
    .regex(/^[A-Z0-9-]+$/, "Identifier may only contain letters, digits and hyphens."),
  contactEmail: emailSchema.optional().or(z.literal("")),
  contactPhone: trimmed(40).optional(),
  address: trimmed(300).optional(),
  adminName: requiredText("Your name", 120),
  adminEmail: emailSchema,
  adminDesignation: trimmed(120).optional(),
  password: z.string().min(8).max(200),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required.").max(200),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password.").max(200),
  newPassword: z.string().min(8).max(200),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z.object({
  token: z.string().min(10).max(200),
  newPassword: z.string().min(8).max(200),
});

export const profileSchema = z.object({
  name: requiredText("Name", 120),
  designation: trimmed(120).optional(),
});

export const organizationSchema = z.object({
  name: requiredText("Organization name", 120),
  contactEmail: emailSchema.optional().or(z.literal("")),
  contactPhone: trimmed(40).optional(),
  address: trimmed(300).optional(),
});

export const departmentSchema = z.object({
  name: requiredText("Department name", 100),
  description: trimmed(300).optional(),
});

export const categorySchema = z.object({
  name: requiredText("Category name", 80),
  description: trimmed(300).optional(),
});

export const createUserSchema = z.object({
  name: requiredText("Name", 120),
  email: emailSchema,
  designation: trimmed(120).optional(),
  departmentId: z.string().trim().max(40).optional(),
  role: z.enum(["ORG_ADMIN", "USER"]),
  password: z.string().min(8).max(200),
});

export const updateUserSchema = z.object({
  userId: z.string().trim().min(1).max(40),
  name: requiredText("Name", 120),
  designation: trimmed(120).optional(),
  departmentId: z.string().trim().max(40).optional(),
  role: z.enum(["ORG_ADMIN", "USER"]),
});

export const memoSchema = z.object({
  subject: requiredText("Subject", 200),
  body: requiredText("Memo body", 20000),
  departmentId: z.string().trim().max(40).optional(),
  categoryId: z.string().trim().max(40).optional(),
  priority: z.enum(["NORMAL", "HIGH", "URGENT"]),
});

export const participantSchema = z.object({
  userId: z.string().trim().min(1).max(40),
  stepType: z.enum(["REVIEW", "APPROVAL"]),
  label: trimmed(80).optional().nullable(),
});

export const workflowActionSchema = z.object({
  action: z.enum(["APPROVE", "REJECT", "REQUEST_CHANGES", "COMPLETE_REVIEW"]),
  comment: trimmed(2000).optional(),
});

export const commentSchema = z.object({
  body: requiredText("Comment", 2000),
});

export const templateSchema = z.object({
  name: requiredText("Template name", 100),
  description: trimmed(300).optional(),
  steps: z
    .array(
      z.object({
        label: requiredText("Step label", 80),
        stepType: z.enum(["REVIEW", "APPROVAL"]),
      }),
    )
    .min(1, "A template needs at least one step.")
    .max(12, "A template can have at most 12 steps."),
});

export const delegationSchema = z.object({
  delegateId: z.string().trim().min(1, "Choose a delegate.").max(40),
  startDate: z.string().trim().min(1, "Choose a start date."),
  endDate: z.string().trim().min(1, "Choose an end date."),
  reason: trimmed(300).optional(),
});

/** Collapses a ZodError into the first readable message per field. */
export function firstError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Please check the form and try again.";
}

/** Turns "" into undefined, which is how optional selects arrive from FormData. */
export function optionalId(value: FormDataEntryValue | null): string | undefined {
  const raw = typeof value === "string" ? value.trim() : "";
  return raw === "" ? undefined : raw;
}
