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

const BLOCKED_DUMMY_WORDS = new Set([
  'test',
  'testing',
  'demo',
  'user',
  'admin',
  'fake',
  'asdf',
  'asdfg',
  'qwerty',
  'zxcv',
  'abcd',
  'xyz',
  'null',
  'none',
  'unknown',
  'sample',
  'guest',
  'name',
  'fullname',
  'learner',
  'student',
]);

/**
 * Collapses extra spaces and normalizes uniform-case human names to clean Title Case.
 */
export function normalizeFullName(rawName: string): string {
  const collapsed = (rawName || '').trim().replace(/\s+/g, ' ');
  if (!collapsed) return '';
  const isAllUpper = collapsed === collapsed.toUpperCase();
  const isAllLower = collapsed === collapsed.toLowerCase();
  if (!isAllUpper && !isAllLower) {
    return collapsed;
  }
  return collapsed
    .split(' ')
    .map((word) => {
      if (!word) return '';
      return word[0].toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

/**
 * Strictly rejects gibberish codes ("PTFSX", "asdfgh", "aaa bbb", single-word entries, digits/symbols)
 * and requires a proper human Full Name (First Name + Last Name).
 */
export function validateFullName(rawName: string): string | null {
  const trimmed = (rawName || '').trim().replace(/\s+/g, ' ');
  if (!trimmed || trimmed.length < 3) {
    return 'Full Name must be at least 3 characters.';
  }
  if (trimmed.length > 80) {
    return 'Full Name cannot exceed 80 characters.';
  }

  // Letters, spaces, optional periods/apostrophes/hyphens only — block digits & random symbols
  if (!/^[A-Za-z][A-Za-z.'\- ]*[A-Za-z.]$/.test(trimmed)) {
    return 'Full name can only contain letters (no numbers or special symbols).';
  }

  const words = trimmed.split(' ').filter(Boolean);
  if (words.length < 2) {
    return 'Enter both your First Name and Last Name (e.g. Priya Sharma).';
  }

  const cleanedWords = words.map((w) => w.replace(/[^A-Za-z]/g, ''));
  if (cleanedWords.some((w) => w.length === 0)) {
    return 'Enter your proper Full Name (First & Last Name).';
  }

  const firstLetters = cleanedWords[0];
  const lastLetters = cleanedWords[cleanedWords.length - 1];

  if (lastLetters.length < 2) {
    return 'Last name must have at least 2 letters.';
  }

  const longestWordLen = Math.max(...cleanedWords.map((w) => w.length));
  if (firstLetters.length < 2 && words.length < 3) {
    return 'First name must have at least 2 letters (e.g. Priya Sharma).';
  }
  if (longestWordLen < 3) {
    return 'Enter your full legal name, not initials only.';
  }

  // Block repeated identical letters like "Aaa Bbb" or "Xxxx Kumar"
  if (cleanedWords.some((w) => /(.)\1{2,}/i.test(w))) {
    return 'Enter your real Full Name (repeated character sequences are not allowed).';
  }

  // Block identical First + Last name (e.g. "Rahul Rahul")
  if (
    cleanedWords.length === 2 &&
    firstLetters.toLowerCase() === lastLetters.toLowerCase()
  ) {
    return 'First Name and Last Name cannot be identical.';
  }

  // Block dummy/placeholder words and unpronounceable consonant-smash codes like "PTFSX"
  for (const word of cleanedWords) {
    const lower = word.toLowerCase();
    if (BLOCKED_DUMMY_WORDS.has(lower)) {
      return 'Enter your real Full Name instead of placeholder text.';
    }
    if (word.length >= 3 && !/[aeiouy]/i.test(word)) {
      return 'Enter a valid human Full Name (avoid random letter codes like PTFSX).';
    }
    if (/[bcdfghjklmnpqrstvwxz]{5,}/i.test(word)) {
      return 'Enter a valid human Full Name.';
    }
  }

  return null;
}

export function normalizeIndianPhone(rawPhone: string): string {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function validateIndianPhone(rawPhone: string): string | null {
  const normalized = normalizeIndianPhone(rawPhone);
  if (!/^[6-9]\d{9}$/.test(normalized)) {
    return 'Enter a valid 10-digit Indian mobile number.';
  }
  // Block fake all-identical or trivially repeated dummy phone numbers like 9999999999 / 9000000000
  if (/^(\d)\1{9}$/.test(normalized) || /^90{9}$/.test(normalized) || /(\d)\1{7,}/.test(normalized)) {
    return 'Enter your real active mobile number (repeated dummy digits are not allowed).';
  }
  return null;
}

export function validateLoginForm(values: LoginFormValues): FieldErrors<LoginFormValues> {
  const errors: FieldErrors<LoginFormValues> = {};
  const id = values.identifier.trim();

  if (!id) {
    errors.identifier = 'Enter your registered email address.';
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

  const fullNameError = validateFullName(values.fullName);
  if (fullNameError) {
    errors.fullName = fullNameError;
  }

  if (!values.email.trim() || !EMAIL_REGEX.test(values.email.trim())) {
    errors.email = 'Enter a valid email address.';
  }

  const phoneError = validateIndianPhone(values.phone);
  if (phoneError) {
    errors.phone = phoneError;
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

export function isSafeExternalHttpUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeRasterImageDataUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || trimmed.length > 280000) return false;
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
}

export function validatePasswordUpdate(
  newPassword: string,
  confirmPassword: string,
): string | null {
  if (!newPassword) {
    return 'Enter a new password.';
  }
  if (newPassword.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (newPassword.length > 128) {
    return 'Password cannot exceed 128 characters.';
  }
  if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
    return 'Include at least one letter and one number for strong security.';
  }
  if (newPassword !== confirmPassword) {
    return 'Passwords do not match. Re-enter both fields.';
  }
  return null;
}

