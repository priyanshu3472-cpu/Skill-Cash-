import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateLoginForm,
  validateSignUpForm,
  getNextSlideIndex,
  getPrevSlideIndex,
  formatSlideCounter,
} from './authValidation';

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

test('validateSignUpForm validates required registration fields', () => {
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
