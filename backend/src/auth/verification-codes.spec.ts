import { vi } from 'vitest';
import { VerificationCodes } from './verification-codes.js';

describe('VerificationCodes', () => {
  const email = 'test@example.com';
  let codes: VerificationCodes;
  beforeEach(() => {
    vi.useFakeTimers();
    codes = new VerificationCodes();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function issue() {
    const attempt = codes.begin(email);
    codes.activate(email, attempt.id, 'hash');
    return () => codes.consume(email, attempt.id, attempt.code);
  }

  it('expires after ten minutes', () => {
    const verify = issue();
    vi.advanceTimersByTime(600000);
    expect(verify).toThrow();
  });

  it('limits incorrect guesses even with the correct code afterwards', () => {
    const { id, code } = codes.begin(email);
    codes.activate(email, id, 'hash');
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      expect(() => codes.consume(email, id, wrong)).toThrow();
    }
    expect(() => codes.consume(email, id, code)).toThrow();
  });

  it('enforces the cooldown and invalidates earlier attempts', () => {
    const first = issue();
    expect(issue).toThrow();
    vi.advanceTimersByTime(60000);
    const second = issue();
    expect(first).toThrow();
    expect(second()).toBe('hash');
    expect(second).toThrow();
  });
});
