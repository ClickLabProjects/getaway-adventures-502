import { describe, expect, it } from 'vitest';
import { cssUrl } from './css';

describe('cssUrl', () => {
  it('escapa comillas y paréntesis', () => {
    const r = cssUrl('a.jpg") ;color:red;("');
    expect(r.startsWith('url("')).toBe(true);
    expect(r.slice(5, -2)).not.toMatch(/["'()\\]/);
  });
});
