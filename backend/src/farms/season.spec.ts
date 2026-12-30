import { test, expect } from 'vitest';
import { SeasonPipe } from './season.js';
test('legacy requests select the first season', () => {
  const pipe = new SeasonPipe();
  expect(pipe.transform(undefined)).toBe(1);
  expect(pipe.transform('2')).toBe(2);
});
test('reject malformed seasons', () => {
  for (const s of ['0', '-2', '1.8', '', ['1', '2']])
    expect(() => new SeasonPipe().transform(s)).toThrow();
});
