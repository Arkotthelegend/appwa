import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeMathDelimiters, parseBulkQuestionsText } from '../src/bulkQuestionParser';

describe('parseBulkQuestionsText', () => {
  it('parses numbered English MCQ with Answer and Explanation', () => {
    const raw = `1. What is the chemical symbol for water?
A) CO2
B) H2O
C) O2
D) NaCl
Answer: B
Explanation: Water has two hydrogen atoms and one oxygen atom.

2. Which gas do plants absorb?
A. Oxygen
B. Carbon dioxide
C. Nitrogen
D. Helium
Ans: B`;
    const cards = parseBulkQuestionsText(raw, { defaultType: 'SINGLE_CHOICE' });
    assert.equal(cards.length, 2);
    assert.equal(cards[0]?.effectiveType, 'SINGLE_CHOICE');
    assert.equal(cards[0]?.prompt, 'What is the chemical symbol for water?');
    assert.equal(cards[0]?.options.length, 4);
    assert.equal(cards[0]?.options[1]?.text, 'H2O');
    assert.equal(cards[0]?.options[1]?.isCorrect, true);
    assert.equal(cards[0]?.options[0]?.isCorrect, false);
    assert.equal(cards[0]?.explanation, 'Water has two hydrogen atoms and one oxygen atom.');
    assert.deepEqual(cards[0]?.warnings, []);
    assert.equal(cards[1]?.options[1]?.isCorrect, true);
  });

  it('parses Myanmar numbering, Myanmar choice letters, and Myanmar directives', () => {
    const raw = `၁။ ရေ၏ ဓာတုသင်္ကေတမှာ အဘယ်နည်း။
က) CO2
ခ) H2O
ဂ) O2
ဃ) NaCl
အဖြေ: ခ
ရှင်းလင်းချက်: ရေသည် ဟိုက်ဒရိုဂျင် ၂ လုံးနှင့် အောက်ဆီဂျင် ၁ လုံး ပါဝင်သည်။`;
    const cards = parseBulkQuestionsText(raw, { defaultType: 'SINGLE_CHOICE' });
    assert.equal(cards.length, 1);
    assert.equal(cards[0]?.effectiveType, 'SINGLE_CHOICE');
    assert.equal(cards[0]?.options[1]?.isCorrect, true);
    assert.equal(cards[0]?.options[1]?.text, 'H2O');
    assert.match(cards[0]?.explanation ?? '', /ဟိုက်ဒရိုဂျင်/);
  });

  it('supports inline correct markers (*B, [x], and trailing (မှန်))', () => {
    const raw = `1. Select H2O
A) CO2
*B) H2O
C) O2
D) NaCl

2. Select primes
- [x] 2
- [ ] 4
- [x] 5
- [ ] 9

3. Myanmar marker
က) CO2
ခ) H2O (မှန်)`;
    const cards = parseBulkQuestionsText(raw, { defaultType: 'SINGLE_CHOICE' });
    assert.equal(cards.length, 3);
    assert.equal(cards[0]?.options[1]?.isCorrect, true);
    assert.equal(cards[1]?.effectiveType, 'MULTIPLE_CHOICE');
    assert.equal(cards[1]?.options.filter((o) => o.isCorrect).length, 2);
    assert.equal(cards[2]?.effectiveType, 'SINGLE_CHOICE');
    assert.equal(cards[2]?.options[1]?.text, 'H2O');
    assert.equal(cards[2]?.options[1]?.isCorrect, true);
  });

  it('infers MULTIPLE_CHOICE from comma-separated answers', () => {
    const raw = `1. Which are noble gases?
A) Helium
B) Oxygen
C) Neon
D) Hydrogen
Answer: A, C`;
    const cards = parseBulkQuestionsText(raw, { defaultType: 'SINGLE_CHOICE' });
    assert.equal(cards.length, 1);
    assert.equal(cards[0]?.effectiveType, 'MULTIPLE_CHOICE');
    assert.deepEqual(
      cards[0]?.options.map((o) => o.isCorrect),
      [true, false, true, false],
    );
  });

  it('maps English and Myanmar True/False answers to canonical မှန်/မှား', () => {
    const raw = `1. Sound travels faster in vacuum than in air.
Answer: False

၂။ ရေသည် 100°C တွင် ဆူသည်။
အဖြေ: မှန်`;
    const cards = parseBulkQuestionsText(raw, { defaultType: 'TRUE_FALSE' });
    assert.equal(cards.length, 2);
    assert.equal(cards[0]?.effectiveType, 'TRUE_FALSE');
    assert.deepEqual(cards[0]?.options, [
      { text: 'မှန်', isCorrect: false },
      { text: 'မှား', isCorrect: true },
    ]);
    assert.equal(cards[1]?.effectiveType, 'TRUE_FALSE');
    assert.deepEqual(cards[1]?.options, [
      { text: 'မှန်', isCorrect: true },
      { text: 'မှား', isCorrect: false },
    ]);
  });

  it('parses Fill-in-the-Blank blocks and compact :: / tab-separated lines', () => {
    const compact = `The chemical formula for water is ____. :: H2O\nSI unit of force\tNewton`;
    const cards = parseBulkQuestionsText(compact, { defaultType: 'FILL_BLANK' });
    assert.equal(cards.length, 2);
    assert.equal(cards[0]?.effectiveType, 'FILL_BLANK');
    assert.equal(cards[0]?.blankAnswer, 'H2O');
    assert.equal(cards[1]?.effectiveType, 'FILL_BLANK');
    assert.equal(cards[1]?.prompt, 'SI unit of force');
    assert.equal(cards[1]?.blankAnswer, 'Newton');

    const block = `1. Opposite of false is ____.\nAnswer: true`;
    const tfBlank = parseBulkQuestionsText(block, { defaultType: 'FILL_BLANK' });
    assert.equal(tfBlank[0]?.effectiveType, 'FILL_BLANK');
    assert.equal(tfBlank[0]?.blankAnswer, 'true');
  });

  it('normalizes math delimiters and preserves multi-line prompts/explanations', () => {
    assert.equal(
      normalizeMathDelimiters('Compute \\(x^2 + 1\\) and \\[E = mc^2\\]'),
      'Compute $x^2 + 1$ and $$E = mc^2$$',
    );
    const raw = `1. Given \\(x = 2\\),
find the value of \\[x^2 + 3\\].
A) 5
B) 7
C) 9
Answer: B
Explanation: Substitute \\(x = 2\\)
to get 4 + 3 = 7.
Difficulty: Hard
Subsection: 2.1
Tags: algebra, warmup`;
    const cards = parseBulkQuestionsText(raw, { defaultType: 'SINGLE_CHOICE' });
    assert.equal(cards.length, 1);
    assert.equal(cards[0]?.prompt, 'Given $x = 2$,\nfind the value of $$x^2 + 3$$.');
    assert.equal(cards[0]?.explanation, 'Substitute $x = 2$\nto get 4 + 3 = 7.');
    assert.equal(cards[0]?.difficulty, 'HARD');
    assert.equal(cards[0]?.subsection, '2.1');
    assert.deepEqual(cards[0]?.tags, ['algebra', 'warmup']);
  });

  it('keeps malformed/incomplete blocks as cards with warnings instead of dropping text', () => {
    const raw = `1. Incomplete question with no choices or answer\n\n2. Another incomplete prompt`;
    const cards = parseBulkQuestionsText(raw, { defaultType: 'SINGLE_CHOICE' });
    assert.equal(cards.length, 2);
    assert.equal(cards[0]?.prompt, 'Incomplete question with no choices or answer');
    assert.ok(cards[0]?.warnings.includes('missingAnswer'));
    assert.ok(cards[0]?.warnings.includes('missingChoices'));
    assert.equal(cards[1]?.prompt, 'Another incomplete prompt');
  });
});
