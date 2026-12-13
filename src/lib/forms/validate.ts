/**
 * Form field rules, shared by the form component (limits, choices) and the Pages Function
 * (the real check). Keep dependency-free: it is bundled into the Cloudflare Function.
 */

export type FormKind = 'contact' | 'partner';
export const PARTNER_TYPES = ['doctor', 'clinic', 'hmo', 'company'] as const;
export type PartnerType = (typeof PARTNER_TYPES)[number];

export const FIELD_LIMITS = {
  name: 100,
  phone: 20,
  email: 254,
  organisation: 150,
  role: 100,
  message: 2000,
} as const;

export type ContactData = {
  form: 'contact';
  name: string;
  phone: string;
  email: string | null;
  message: string;
};
export type PartnerData = {
  form: 'partner';
  name: string;
  organisation: string;
  role: string;
  type: PartnerType;
  phone: string;
  email: string;
  message: string;
};
export type FormData = ContactData | PartnerData;

export type ValidationResult = { ok: true; data: FormData } | { ok: false; fields: string[] };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[+()\-\s\d]{7,20}$/;

/** Trim, drop control characters (keep newlines in messages), collapse inner whitespace. */
function clean(value: unknown, multiline = false): string {
  if (typeof value !== 'string') return '';
  // \p{Cc} = control characters. Messages keep their line breaks.
  const noControls = value.replace(multiline ? /[^\P{Cc}\n]/gu : /\p{Cc}/gu, ' ');
  return multiline
    ? noControls
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    : noControls.replace(/\s+/g, ' ').trim();
}

export function validate(input: Record<string, unknown>): ValidationResult {
  const form = input.form;
  if (form !== 'contact' && form !== 'partner') return { ok: false, fields: ['form'] };

  const bad: string[] = [];
  const text = (key: keyof typeof FIELD_LIMITS, min: number, required = true) => {
    const v = clean(input[key], key === 'message');
    if ((!v && required) || (v && (v.length < min || v.length > FIELD_LIMITS[key]))) bad.push(key);
    return v;
  };

  const name = text('name', 2);
  const phone = text('phone', 7);
  if (phone && (!PHONE.test(phone) || (phone.match(/\d/g)?.length ?? 0) < 7)) bad.push('phone');
  const emailRequired = form === 'partner';
  const email = text('email', 6, emailRequired);
  if (email && !EMAIL.test(email)) bad.push('email');
  const message = text('message', 5);

  if (form === 'contact') {
    if (bad.length) return { ok: false, fields: [...new Set(bad)] };
    return { ok: true, data: { form, name, phone, email: email || null, message } };
  }

  const organisation = text('organisation', 2);
  const role = text('role', 2);
  const type = clean(input.type);
  if (!(PARTNER_TYPES as readonly string[]).includes(type)) bad.push('type');
  if (bad.length) return { ok: false, fields: [...new Set(bad)] };
  return {
    ok: true,
    data: { form, name, organisation, role, type: type as PartnerType, phone, email, message },
  };
}
