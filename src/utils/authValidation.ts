export interface LoginFormValues {
  identifier: string;
  password: string;
}

export interface SignUpFormValues {
  fullName: string;
  email: string;
  phone: string;
  packId: string;
  referralCode: string;
  password: string;
}

export type FieldErrors<T> = Partial<Record<keyof T, string>>;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^(?:\+91[\s-]?)?[6-9]\d{9}$/;

export function validateLoginForm(values: LoginFormValues): FieldErrors<LoginFormValues> {
  const errors: FieldErrors<LoginFormValues> = {};
  const id = values.identifier.trim();

  if (!id) {
    errors.identifier = 'Enter your registered email or mobile number.';
  } else if (!EMAIL_REGEX.test(id) && !PHONE_REGEX.test(id.replace(/\s+/g, ''))) {
    errors.identifier = 'Enter a valid email address or 10-digit Indian mobile number.';
  }

  if (!values.password) {
    errors.password = 'Password is required.';
  } else if (values.password.length < 6) {
    errors.password = 'Password must be at least 6 characters.';
  }

  return errors;
}

export function validateSignUpForm(values: SignUpFormValues): FieldErrors<SignUpFormValues> {
  const errors: FieldErrors<SignUpFormValues> = {};

  if (!values.fullName.trim() || values.fullName.trim().length < 2) {
    errors.fullName = 'Enter your full name (at least 2 characters).';
  }

  if (!values.email.trim() || !EMAIL_REGEX.test(values.email.trim())) {
    errors.email = 'Enter a valid email address.';
  }

  const normalizedPhone = values.phone.trim().replace(/[\s-]/g, '');
  if (!normalizedPhone || !PHONE_REGEX.test(normalizedPhone)) {
    errors.phone = 'Enter a valid 10-digit mobile number.';
  }

  if (!values.packId.trim()) {
    errors.packId = 'Select a starter pack.';
  }

  if (!values.password || values.password.length < 6) {
    errors.password = 'Create a password with at least 6 characters.';
  }

  return errors;
}

export function getNextSlideIndex(current: number, total: number): number {
  if (total <= 0) return 0;
  return (current + 1) % total;
}

export function getPrevSlideIndex(current: number, total: number): number {
  if (total <= 0) return 0;
  return (current - 1 + total) % total;
}

export function formatSlideCounter(index: number, total: number): string {
  const safeTotal = Math.max(1, total);
  const currentNum = ((index % safeTotal) + safeTotal) % safeTotal + 1;
  return `${String(currentNum).padStart(2, '0')} / ${String(safeTotal).padStart(2, '0')}`;
}
