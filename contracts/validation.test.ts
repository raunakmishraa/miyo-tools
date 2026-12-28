import { readableQr } from './qr.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  rootAlias,
  generateBase62Code,
  validateCustomAlias,
  validateDestinationUrl,
  validateQrDestination,
  validateReturnRoute,
} from './validation.ts';

test('validateDestinationUrl accepts valid https URLs and preserves query/fragment', () => {
  const input = 'https://school.example/admissions?b=2&a=1&x=hello%20world#form';
  const result = validateDestinationUrl(input, ['miyo-tools.workers.dev']);
  assert.equal(result.ok, true);
  assert.equal(result.hostname, 'school.example');
  assert.equal(result.normalized, input);
});

test('validateDestinationUrl suggests https for bare domain', () => {
  const result = validateDestinationUrl('school.example/admissions');
  assert.equal(result.ok, false);
  assert.equal(result.suggestedHttps, 'https://school.example/admissions');
});

test('validateDestinationUrl rejects credentials, IPs, localhost, backslashes, and loops', () => {
  assert.equal(validateDestinationUrl('https://user:pass@example.com').ok, false);
  assert.equal(validateDestinationUrl('http://127.0.0.1/admin').ok, false);
  assert.equal(validateDestinationUrl('http://localhost:3000/test').ok, false);
  assert.equal(validateDestinationUrl('https://example.com\\evil').ok, false);
  assert.equal(validateDestinationUrl('javascript:alert(1)').ok, false);
  assert.equal(
    validateDestinationUrl('https://miyo-tools.workers.dev/r/abc1234', [
      'miyo-tools.workers.dev',
    ]).ok,
    false
  );
});

test('validateCustomAlias enforces charset, length, and case-insensitive reserved words', () => {
  assert.equal(validateCustomAlias('apply-2026').ok, true);
  assert.equal(validateCustomAlias('ab').ok, false);
  assert.equal(validateCustomAlias('API').ok, false);
  assert.equal(validateCustomAlias('Admin').ok, false);
  assert.equal(validateCustomAlias('plans').ok, false);
  assert.equal(validateCustomAlias('bad alias').ok, false);
});

test('validateReturnRoute rejects external redirects', () => {
  assert.equal(validateReturnRoute('/app/teams'), '/app/teams');
  assert.equal(validateReturnRoute('https://evil.example'), '/');
  assert.equal(validateReturnRoute('//evil.example'), '/');
  assert.equal(validateReturnRoute('/tools/qr-generator'), '/tools/qr-generator');
  assert.equal(validateReturnRoute('/plans?from=foo'), '/plans');
});

test('generateBase62Code creates 7-char alphanumeric codes', () => {
  const code = generateBase62Code(7);
  assert.match(code, /^[A-Za-z0-9]{7}$/);
});

test('short URLs preserve case, avoid app routes and block redirect loops', () => {
  assert.equal(rootAlias('/Sale-123'), 'Sale-123');
  for (const path of ['/app', '/plans', '/HELP', '/sign-in', '/r/abc', '/assets/file.js', '/']) {
    assert.equal(rootAlias(path), null);
  }
  assert.equal(validateDestinationUrl('https://example.org/Sale-123', ['example.org']).ok, false);
});

test('contact actions are confined to static QR destinations', () => {
  for (const text of ['tel:+97712345678', 'mailto:me@example.org', 'sms:12345']) {
    assert.equal(validateQrDestination(text).normalized, text);
    assert.equal(validateDestinationUrl(text).ok, false);
  }
  assert.equal(validateQrDestination('tel:+1 (555) 123-4567').normalized, 'tel:+15551234567');
  for (const text of ['mailto:', 'tel:', 'sms:abc', 'javascript:alert(1)', 'https://wa.me/', 'https://www.facebook.com/']) {
    assert.equal(validateQrDestination(text).ok, false);
  }
  assert.equal(validateQrDestination('https://wa.me/97712345678').ok, true);
});

test('QR colors require valid hex and dark modules against a light background', () => {
  assert.ok(readableQr('#000000', '#FFFFFF'));
  assert.ok(readableQr('#123456', '#FFFACC'));
  assert.ok(!readableQr('#FFFFFF', '#000000'));
  assert.ok(!readableQr('#EEEEEE', '#FFFFFF'));
  assert.ok(!readableQr('invalid', '#FFFFFF'));
});
