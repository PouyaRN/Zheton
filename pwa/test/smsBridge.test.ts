import { describe, expect, it } from 'vitest';
import {
  buildCleanUrlWithoutSms,
  buildShortcutUrlTemplate,
  extractSmsFromLocation,
  MAX_SMS_LENGTH,
} from '../src/platform/smsBridge';

describe('iOS SMS Bridge & Shortcut Receiver', () => {
  it('extracts ?sms= and Web Share ?text= payloads, strips NULs, and clamps length', () => {
    const res1 = extractSmsFromLocation('?sms=%D8%A8%D8%B1%D8%AF%D8%A7%D8%B4%D8%AA%201500000%20%D8%B1%DB%8C%D8%A7%D9%84&sender=Blu');
    expect(res1).toEqual({
      rawSms: 'برداشت 1500000 ریال',
      sender: 'Blu',
    });

    const res2 = extractSmsFromLocation('?text=واریز%20حقوق%00&from=BankMellat');
    expect(res2).toEqual({
      rawSms: 'واریز حقوق',
      sender: 'BankMellat',
    });

    const overlong = 'a'.repeat(MAX_SMS_LENGTH + 250);
    const res3 = extractSmsFromLocation(`?body=${overlong}`);
    expect(res3?.rawSms).toHaveLength(MAX_SMS_LENGTH);

    expect(extractSmsFromLocation('')).toBeNull();
    expect(extractSmsFromLocation('?foo=bar')).toBeNull();
  });

  it('scrubs SMS query keys while preserving unrelated params and fragment', () => {
    const clean = buildCleanUrlWithoutSms(
      '/Zheton/',
      '?sms=secret+txn&sender=Mellat&tab=goals',
      '#section=2',
    );
    expect(clean).toBe('/Zheton/?tab=goals#section=2');

    const onlySms = buildCleanUrlWithoutSms('/Zheton/', '?text=hello&title=msg', '');
    expect(onlySms).toBe('/Zheton/');
  });

  it('builds clean ?sms= template URL for Apple Shortcuts', () => {
    expect(buildShortcutUrlTemplate('https://pouyarn.github.io/', 'Zheton/')).toBe(
      'https://pouyarn.github.io/Zheton/?sms=',
    );
  });
});
