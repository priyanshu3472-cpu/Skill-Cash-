import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateLoginForm,
  validateSignUpForm,
  validateFullName,
  normalizeFullName,
  validateIndianPhone,
  validatePasswordUpdate,
  isSafeExternalHttpUrl,
  getNextSlideIndex,
  getPrevSlideIndex,
  formatSlideCounter,
} from './authValidation';

test('validateFullName blocks <3 chars, gibberish codes like PTFSX, numbers, and single words', () => {
  assert.equal(validateFullName('A'), 'Full Name must be at least 3 characters.');
  assert.equal(validateFullName('Al'), 'Full Name must be at least 3 characters.');
  assert.ok(validateFullName('PTFSX'));
  assert.ok(validateFullName('PTFSX Kumar'));
  assert.ok(validateFullName('Rahul'));
  assert.ok(validateFullName('Test User'));
  assert.ok(validateFullName('Rahul123 Sharma'));
  assert.ok(validateFullName('Aaa Bbb'));
  assert.ok(validateFullName('Rahul Rahul'));

  assert.equal(validateFullName('Priyanshu Raj'), null);
  assert.equal(validateFullName('Aarav Sharma'), null);
  assert.equal(validateFullName('Lakshmi Narayanan'), null);
  assert.equal(validateFullName('S. K. Verma'), null);
  assert.equal(normalizeFullName('  PRIYANSHU   RAJ  '), 'Priyanshu Raj');
});

test('isSafeExternalHttpUrl accepts https/http and blocks javascript/data schemes', () => {
  assert.equal(isSafeExternalHttpUrl('https://educash.in/notes.pdf'), true);
  assert.equal(isSafeExternalHttpUrl('http://localhost:3000/guide'), true);
  assert.equal(isSafeExternalHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeExternalHttpUrl('not a url'), false);
});

test('validateIndianPhone rejects dummy repeated digits and invalid lengths while validating real numbers', () => {
  assert.ok(validateIndianPhone('987654321'));
  assert.ok(validateIndianPhone('98765432109'));
  assert.ok(validateIndianPhone('9999999999'));
  assert.ok(validateIndianPhone('9000000000'));
  assert.ok(validateIndianPhone('1234567890'));
  assert.equal(validateIndianPhone('+91 9876543210'), null);
  assert.equal(validateIndianPhone('09876543210'), null);
  assert.equal(validateIndianPhone('9820112233'), null);
});

test('validateLoginForm rejects empty or invalid inputs and accepts email or phone', () => {
  const emptyErrors = validateLoginForm({ identifier: '', password: '' });
  assert.ok(emptyErrors.identifier);
  assert.ok(emptyErrors.password);

  const invalidErrors = validateLoginForm({ identifier: 'not-an-email', password: '123' });
  assert.ok(invalidErrors.identifier);
  assert.ok(invalidErrors.password);

  const validEmail = validateLoginForm({ identifier: 'arjun@educash.in', password: 'secret123' });
  assert.deepEqual(validEmail, {});

  const validPhone = validateLoginForm({ identifier: '9876543210', password: 'secret123' });
  assert.deepEqual(validPhone, {});
});

test('validateSignUpForm validates required registration fields including strict Full Name', () => {
  const emptyErrors = validateSignUpForm({
    fullName: '',
    email: '',
    phone: '',
    packId: '',
    referralCode: '',
    password: '',
  });
  assert.ok(emptyErrors.fullName);
  assert.ok(emptyErrors.email);
  assert.ok(emptyErrors.phone);
  assert.ok(emptyErrors.packId);
  assert.ok(emptyErrors.password);

  const gibberishErrors = validateSignUpForm({
    fullName: 'PTFSX',
    email: 'priyanshu@example.com',
    phone: '9876543210',
    packId: 'digital-marketing',
    referralCode: '',
    password: 'strongpassword',
  });
  assert.ok(gibberishErrors.fullName);

  const valid = validateSignUpForm({
    fullName: 'Priyanshu Kumar',
    email: 'priyanshu@example.com',
    phone: '+91 9876543210',
    packId: 'digital-marketing',
    referralCode: 'EDU50',
    password: 'strongpassword',
  });
  assert.deepEqual(valid, {});
});

test('carousel slide helpers wrap forward, backward, and format counter cleanly', () => {
  assert.equal(getNextSlideIndex(0, 5), 1);
  assert.equal(getNextSlideIndex(4, 5), 0);
  assert.equal(getPrevSlideIndex(0, 5), 4);
  assert.equal(getPrevSlideIndex(2, 5), 1);
  assert.equal(formatSlideCounter(0, 5), '01 / 05');
  assert.equal(formatSlideCounter(4, 5), '05 / 05');
});

test('validatePasswordUpdate enforces length, letter+number complexity, and confirmation match', () => {
  assert.ok(validatePasswordUpdate('', ''));
  assert.ok(validatePasswordUpdate('short1', 'short1'));
  assert.ok(validatePasswordUpdate('onlyletters', 'onlyletters'));
  assert.ok(validatePasswordUpdate('12345678', '12345678'));
  assert.ok(validatePasswordUpdate('StrongPass1', 'Mismatch1'));
  assert.equal(validatePasswordUpdate('StrongPass1', 'StrongPass1'), null);
});

