import { describe, expect, it } from 'vitest';
import { keepTailTogether } from '@/lib/typography';

const NB = '\u00A0';

describe('keepTailTogether', () => {
  it('joins the last two words so a name is never alone on a line', () => {
    expect(keepTailTogether('Good to see you again, Ebie!')).toBe(`Good to see you again,${NB}Ebie!`);
    expect(keepTailTogether('Welcome back, champ!')).toBe(`Welcome back,${NB}champ!`);
  });
  it('leaves single words and very long tails alone', () => {
    expect(keepTailTogether('Hello')).toBe('Hello');
    expect(keepTailTogether('Ready when you are, Thabo_Mokoena_Junior.')).toBe('Ready when you are, Thabo_Mokoena_Junior.');
    expect(keepTailTogether('Kuhle ukukubona kwakhona, Nomvula!')).toBe('Kuhle ukukubona kwakhona, Nomvula!');
  });
  it('works for Thai and Arabic', () => {
    expect(keepTailTogether('ไปต่อกัน Ebie!')).toBe(`ไปต่อกัน${NB}Ebie!`);
    // a long phrase is left to the browser so it can never force a line wider than the screen
    expect(keepTailTogether('ดีใจที่ได้เจอกันอีก Ebie!')).toBe('ดีใจที่ได้เจอกันอีก Ebie!');
    expect(keepTailTogether('أهلاً بعودتك، Ebie!')).toContain(NB);
  });
});
