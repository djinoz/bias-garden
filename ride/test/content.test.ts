import { describe, expect, it } from 'vitest';
import { biases } from '../src/content';

// Limits that keep a scene, its three answers and its feedback compact on a phone.
const LIMITS = { text: 45, question: 9, answer: 16, why: 65 };
const words = (s: string) => s.trim().split(/\s+/).length;
const scenes = biases.flatMap((b) => b.scenes.map((s) => ({ bias: b.id, ...s })));

describe('bias garden content', () => {
  it('has eleven flowers with five scenes each', () => {
    expect(biases).toHaveLength(11);
    for (const b of biases) expect(b.scenes, b.id).toHaveLength(5);
    expect(new Set(scenes.map((s) => s.text)).size).toBe(scenes.length);
  });

  it.each(scenes.map((s) => [s.bias, s.text.slice(0, 40), s] as const))('%s: “%s…” fits the screen', (_b, _t, s) => {
    expect(words(s.text)).toBeLessThanOrEqual(LIMITS.text);
    expect(words(s.question)).toBeLessThanOrEqual(LIMITS.question);
    expect(s.question.endsWith('?')).toBe(true);
    for (const a of [s.good, s.tempting, s.other]) expect(words(a), a).toBeLessThanOrEqual(LIMITS.answer);
    expect(words(s.why)).toBeLessThanOrEqual(LIMITS.why);
    expect(new Set([s.good, s.tempting, s.other]).size).toBe(3);
  });

  it('has no mangled numbers (e.g. a lost “$100” leaving “Around ,000”)', () => {
    for (const s of scenes) {
      for (const field of [s.text, s.good, s.tempting, s.other, s.why]) expect(field, field).not.toMatch(/(^|\s)[,.]\d|\$(?!\d)/);
    }
  });

  it('is about named people, never the learner', () => {
    for (const s of scenes) {
      for (const field of [s.text, s.question, s.good, s.tempting, s.other]) {
        expect(field, field).not.toMatch(/(?<![-\w])(you|your|yours|yourself)(?![-\w])/i);
      }
    }
  });

  // Length must not give the counter-move away. Conjunction scenes are exempt: there the broader,
  // shorter statement is the lesson itself.
  const judged = scenes.filter((s) => s.bias !== 'conjunction');

  it('keeps the three answers of a scene close in length', () => {
    for (const s of judged) {
      const lengths = [s.good.length, s.tempting.length, s.other.length];
      expect(Math.max(...lengths) - Math.min(...lengths), s.text).toBeLessThanOrEqual(25);
    }
  });

  it('does not make the counter-move predictably the longest, shortest or middle answer', () => {
    const rank = (s: (typeof judged)[number]) =>
      s.good.length > Math.max(s.tempting.length, s.other.length)
        ? 'longest'
        : s.good.length < Math.min(s.tempting.length, s.other.length)
          ? 'shortest'
          : 'middle';
    for (const r of ['longest', 'shortest', 'middle']) {
      expect(judged.filter((s) => rank(s) === r).length / judged.length, r).toBeLessThanOrEqual(0.5);
    }
  });
});
