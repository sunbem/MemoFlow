/** Shared shape for every `useActionState` form in the app. */
export type FormState = {
  error?: string;
  success?: string;
  /** Echoed back so a rejected form can be re-rendered with the user's input. */
  values?: Record<string, string>;
};

export const emptyFormState: FormState = {};

export function formValues(formData: FormData, keys: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of keys) {
    const value = formData.get(key);
    // Passwords are never echoed back into the re-rendered form.
    if (typeof value === "string" && !key.toLowerCase().includes("password")) {
      out[key] = value;
    }
  }
  return out;
}
