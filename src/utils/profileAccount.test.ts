import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getUserDisplayInitial,
  parseCurrentDeviceLabel,
  validatePayoutUpi,
  validateProfileEditForm,
} from './profileAccount';

test('getUserDisplayInitial derives uppercase first letter from display name', () => {
  assert.equal(getUserDisplayInitial('Priya Verma', 'Priya'), 'P');
  assert.equal(getUserDisplayInitial('  rahul sharma'), 'R');
  assert.equal(getUserDisplayInitial('', 'senpai'), 'S');
  assert.equal(getUserDisplayInitial('', ''), 'U');
});

test('parseCurrentDeviceLabel formats browser and OS cleanly', () => {
  assert.equal(
    parseCurrentDeviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36'),
    'Google Chrome on Windows',
  );
  assert.equal(
    parseCurrentDeviceLabel('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36'),
    'Google Chrome on Android',
  );
  assert.equal(
    parseCurrentDeviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile Safari/604.1'),
    'Safari on iOS',
  );
});

test('validateProfileEditForm validates name and 10-digit Indian phone numbers', () => {
  assert.equal(validateProfileEditForm('Priya Verma', '9876543210'), null);
  assert.match(validateProfileEditForm('P', '9876543210') ?? '', /full name/i);
  assert.match(validateProfileEditForm('Priya Verma', '12345') ?? '', /mobile number/i);
});

test('validatePayoutUpi accepts valid UPI handles and rejects malformed strings', () => {
  assert.equal(validatePayoutUpi(''), true);
  assert.equal(validatePayoutUpi('priya.verma@okicici'), true);
  assert.equal(validatePayoutUpi('invalid-upi'), false);
  assert.equal(validatePayoutUpi('name@123'), false);
});
