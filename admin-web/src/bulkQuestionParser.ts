export type BulkEffectiveType = 'SINGLE_CHOICE' | 'FILL_BLANK' | 'TRUE_FALSE' | 'MULTIPLE_CHOICE';
export type BulkDifficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type BulkImageAsset = { id: string; alt: string };

export type BulkOption = {
  text: string;
  isCorrect: boolean;
};

export type BulkWarning =
  | 'missingAnswer'
  | 'missingChoices'
  | 'tooManyChoices'
  | 'unmatchedAnswer';

export type BulkCardDraft = {
  id: string;
  effectiveType: BulkEffectiveType;
  prompt: string;
  options: BulkOption[];
  blankAnswer: string;
  explanation: string;
  difficulty?: BulkDifficulty;
  subsection?: string;
  tags: string[];
  image: BulkImageAsset | null;
  explanationImage: BulkImageAsset | null;
  warnings: BulkWarning[];
};

export type ParseBulkOptions = {
  defaultType: BulkEffectiveType;
};

export const TRUE_FALSE_CANONICAL = ['မှန်', 'မှား'] as const;
const ENGLISH_CHOICE_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const MYANMAR_CHOICE_LETTERS = ['က', 'ခ', 'ဂ', 'ဃ', 'င', 'စ', 'ဆ', 'ဇ'];

const QUESTION_HEADER_RE =
  /^\s*(?:Q(?:uestion)?\s*[\d၀-၉]*\s*[.):။\-–—]|[\d၀-၉]+\s*[.)။]|\([\d၀-၉]+\)|မေးခွန်း\s*[\d၀-၉]*\s*[.:။\-–—]?)\s+/iu;
const SEPARATOR_LINE_RE = /^\s*-{3,}\s*$/;

const LETTER_CHOICE_RE =
  /^\s*(\*\s*)?(?:\(([A-Ha-h])\)|([A-Ha-h])\s*[.)]|([ကခဂဃငစဆဇ])\s*[.)။]|\(([ကခဂဃငစဆဇ])\))\s+(.+)$/u;
const CHECKBOX_CHOICE_RE = /^\s*-\s*\[([ xX])\]\s+(.+)$/;
const BULLET_CHOICE_RE = /^\s*\*\s+(?!\*)(.+)$/;

const ANSWER_LINE_RE =
  /^\s*(?:Answer|Ans|Correct(?:\s+Answer)?|Key|အဖြေမှန်|အဖြေ)\s*[:：\-–—]\s*(.+)$/iu;
const EXPLANATION_LINE_RE =
  /^\s*(?:Explanation|Exp|Explain|Reason|Note|ရှင်းလင်းချက်|ဖြေရှင်းချက်)\s*[:：\-–—]\s*(.*)$/iu;
const DIFFICULTY_LINE_RE = /^\s*(?:Difficulty|Level|အခက်အခဲ)\s*[:：]\s*(.+)$/iu;
const SUBSECTION_LINE_RE = /^\s*(?:Subsection|Section|Sub|အခန်းခွဲ)\s*[:：]\s*(.+)$/iu;
const TAGS_LINE_RE = /^\s*(?:Tags?|အမှတ်အသား)\s*[:：]\s*(.+)$/iu;

const TRAILING_CORRECT_RE = /\s*(?:\((?:correct|မှန်)\)|\[(?:correct|မှန်)\]|[✓✔])\s*$/iu;

let nextCardSeq = 1;
export function newBulkCardId(): string {
  return `bulk-${Date.now().toString(36)}-${(nextCardSeq++).toString(36)}`;
}

/** Normalizes \(...\) and \[...\] math delimiters to $...$ and $$...$$ for Markdown/KaTeX rendering. */
export function normalizeMathDelimiters(text: string): string {
  return text
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, inner: string) => `$$${inner.trim()}$$`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, inner: string) => `$${inner.trim()}$`);
}

export function normalizePromptForDedup(value: string): string {
  return value.normalize().trim().replace(/\s+/gu, ' ').toLowerCase();
}

export function createEmptyBulkCard(effectiveType: BulkEffectiveType): BulkCardDraft {
  return {
    id: newBulkCardId(),
    effectiveType,
    prompt: '',
    options:
      effectiveType === 'TRUE_FALSE'
        ? TRUE_FALSE_CANONICAL.map((text, index) => ({ text, isCorrect: index === 0 }))
        : effectiveType === 'FILL_BLANK'
          ? []
          : [0, 1, 2, 3].map((index) => ({
              text: '',
              isCorrect: effectiveType === 'MULTIPLE_CHOICE' ? index < 2 : index === 0,
            })),
    blankAnswer: '',
    explanation: '',
    tags: [],
    image: null,
    explanationImage: null,
    warnings: [],
  };
}

function parseDifficulty(raw: string): BulkDifficulty | undefined {
  const value = raw.trim().toLowerCase();
  if (['easy', 'e', 'လွယ်', 'အလွယ်'].includes(value)) return 'EASY';
  if (['medium', 'med', 'm', 'normal', 'အလယ်', 'အလယ်အလတ်', 'ပုံမှန်'].includes(value)) return 'MEDIUM';
  if (['hard', 'h', 'difficult', 'ခက်', 'အခက်'].includes(value)) return 'HARD';
  return undefined;
}

function parseBooleanToken(raw: string): boolean | null {
  const normalized = raw.normalize().trim().toLowerCase().replace(/[.။!]+$/gu, '').trim();
  if (['true', 't', 'yes', 'မှန်', 'မှန်သည်', 'အမှန်'].includes(normalized)) return true;
  if (['false', 'f', 'no', 'မှား', 'မှားသည်', 'အမှား'].includes(normalized)) return false;
  return null;
}

function isChoiceLine(line: string): boolean {
  return LETTER_CHOICE_RE.test(line) || CHECKBOX_CHOICE_RE.test(line) || BULLET_CHOICE_RE.test(line);
}

function parseChoiceLine(line: string): { text: string; isCorrect: boolean } | null {
  const letterMatch = LETTER_CHOICE_RE.exec(line);
  if (letterMatch) {
    const leadingStar = Boolean(letterMatch[1]);
    let text = (letterMatch[6] ?? '').trim();
    const trailingCorrect = TRAILING_CORRECT_RE.test(text);
    if (trailingCorrect) {
      const stripped = text.replace(TRAILING_CORRECT_RE, '').trim();
      if (stripped) text = stripped;
    }
    return { text, isCorrect: leadingStar || trailingCorrect };
  }

  const checkboxMatch = CHECKBOX_CHOICE_RE.exec(line);
  if (checkboxMatch) {
    const checked = checkboxMatch[1]?.toLowerCase() === 'x';
    let text = (checkboxMatch[2] ?? '').trim();
    const trailingCorrect = TRAILING_CORRECT_RE.test(text);
    if (trailingCorrect) {
      const stripped = text.replace(TRAILING_CORRECT_RE, '').trim();
      if (stripped) text = stripped;
    }
    return { text, isCorrect: checked || trailingCorrect };
  }

  const bulletMatch = BULLET_CHOICE_RE.exec(line);
  if (bulletMatch) {
    let text = (bulletMatch[1] ?? '').trim();
    const trailingCorrect = TRAILING_CORRECT_RE.test(text);
    if (trailingCorrect) {
      const stripped = text.replace(TRAILING_CORRECT_RE, '').trim();
      if (stripped) text = stripped;
    }
    return { text, isCorrect: trailingCorrect };
  }

  return null;
}

function myanmarDigitsToAscii(text: string): string {
  return text.replace(/[၀-၉]/g, (digit) => String(digit.charCodeAt(0) - 0x1040));
}

function resolveAnswerIndices(answerText: string, options: BulkOption[]): { indices: number[]; unmatched: boolean } {
  const rawTokens = answerText
    .split(/[,၊&+]+|\s+\band\b\s+/iu)
    .map((token) => token.trim())
    .filter(Boolean);
  if (!rawTokens.length) return { indices: [], unmatched: false };

  const indices = new Set<number>();
  let unmatched = false;

  for (const rawToken of rawTokens) {
    const cleaned = rawToken
      .replace(/^\((.+)\)$/u, '$1')
      .replace(/^[*\s]+|[.)။:\s]+$/gu, '')
      .trim();
    if (!cleaned) continue;

    const upper = cleaned.toUpperCase();
    const engIdx = ENGLISH_CHOICE_LETTERS.indexOf(upper);
    if (engIdx >= 0 && engIdx < options.length) {
      indices.add(engIdx);
      continue;
    }

    const myIdx = MYANMAR_CHOICE_LETTERS.indexOf(cleaned);
    if (myIdx >= 0 && myIdx < options.length) {
      indices.add(myIdx);
      continue;
    }

    const ascii = myanmarDigitsToAscii(cleaned);
    if (/^[1-8]$/.test(ascii)) {
      const numIdx = Number(ascii) - 1;
      if (numIdx >= 0 && numIdx < options.length) {
        indices.add(numIdx);
        continue;
      }
    }

    const normalizedTarget = normalizeMathDelimiters(cleaned).normalize().trim().toLowerCase();
    const exactIdx = options.findIndex(
      (opt) => opt.text.normalize().trim().toLowerCase() === normalizedTarget,
    );
    if (exactIdx >= 0) {
      indices.add(exactIdx);
      continue;
    }

    unmatched = true;
  }

  return { indices: [...indices], unmatched };
}

function splitIntoBlocks(normalizedRaw: string): string[][] {
  const lines = normalizedRaw.split('\n');
  const hasSeparators = lines.some((line) => SEPARATOR_LINE_RE.test(line));
  const hasNumberedHeaders = lines.some((line) => QUESTION_HEADER_RE.test(line));

  if (hasSeparators) {
    const blocks: string[][] = [];
    let current: string[] = [];
    for (const line of lines) {
      if (SEPARATOR_LINE_RE.test(line)) {
        if (current.some((l) => l.trim().length > 0)) {
          blocks.push(current);
          current = [];
        }
        continue;
      }
      if (hasNumberedHeaders && QUESTION_HEADER_RE.test(line) && current.some((l) => l.trim().length > 0)) {
        blocks.push(current);
        current = [line];
      } else {
        current.push(line);
      }
    }
    if (current.some((l) => l.trim().length > 0)) blocks.push(current);
    return blocks;
  }

  if (hasNumberedHeaders) {
    const blocks: string[][] = [];
    let current: string[] = [];
    for (const line of lines) {
      if (QUESTION_HEADER_RE.test(line) && current.some((l) => l.trim().length > 0)) {
        blocks.push(current);
        current = [line];
      } else {
        current.push(line);
      }
    }
    if (current.some((l) => l.trim().length > 0)) blocks.push(current);
    return blocks;
  }

  return normalizedRaw
    .split(/\n\s*\n+/)
    .map((chunk) => chunk.split('\n'))
    .filter((block) => block.some((line) => line.trim().length > 0));
}

function parseCompactLine(line: string, defaultType: BulkEffectiveType): BulkCardDraft | null {
  let delimiterIdx = line.indexOf('\t');
  let delimiterLen = 1;
  if (delimiterIdx < 0) {
    delimiterIdx = line.indexOf(' :: ');
    delimiterLen = 4;
  }
  if (delimiterIdx < 0) return null;

  const rawPrompt = line.slice(0, delimiterIdx).replace(QUESTION_HEADER_RE, '').trim();
  const rawAnswer = line.slice(delimiterIdx + delimiterLen).trim();
  const prompt = normalizeMathDelimiters(rawPrompt);
  const answer = normalizeMathDelimiters(rawAnswer);
  if (!prompt && !answer) return null;

  const boolVal = parseBooleanToken(answer);
  const isTrueFalse = boolVal !== null && (defaultType === 'TRUE_FALSE' || !prompt.includes('____'));

  if (isTrueFalse) {
    return {
      id: newBulkCardId(),
      effectiveType: 'TRUE_FALSE',
      prompt,
      options: TRUE_FALSE_CANONICAL.map((text, index) => ({ text, isCorrect: (index === 0) === boolVal })),
      blankAnswer: '',
      explanation: '',
      tags: [],
      image: null,
      explanationImage: null,
      warnings: [],
    };
  }

  return {
    id: newBulkCardId(),
    effectiveType: 'FILL_BLANK',
    prompt,
    options: [],
    blankAnswer: answer,
    explanation: '',
    tags: [],
    image: null,
    explanationImage: null,
    warnings: answer ? [] : ['missingAnswer'],
  };
}

function parseSingleBlock(rawLines: string[], defaultType: BulkEffectiveType): BulkCardDraft {
  const lines = [...rawLines];
  while (lines.length && !lines[0]?.trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1]?.trim()) lines.pop();

  if (lines.length) {
    lines[0] = (lines[0] ?? '').replace(QUESTION_HEADER_RE, '').trimStart();
  }

  const promptLines: string[] = [];
  const rawChoices: BulkOption[] = [];
  const explanationLines: string[] = [];
  let rawAnswer = '';
  let difficulty: BulkDifficulty | undefined;
  let subsection: string | undefined;
  let tags: string[] = [];
  let section: 'prompt' | 'choices' | 'answer' | 'explanation' = 'prompt';

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (section === 'explanation' && explanationLines.length) explanationLines.push('');
      else if (section === 'prompt' && promptLines.length) promptLines.push('');
      continue;
    }

    const diffMatch = DIFFICULTY_LINE_RE.exec(line);
    if (diffMatch) {
      difficulty = parseDifficulty(diffMatch[1] ?? '');
      continue;
    }

    const subMatch = SUBSECTION_LINE_RE.exec(line);
    if (subMatch) {
      const value = (subMatch[1] ?? '').trim().slice(0, 34);
      if (value) subsection = value;
      continue;
    }

    const tagsMatch = TAGS_LINE_RE.exec(line);
    if (tagsMatch) {
      tags = (tagsMatch[1] ?? '').split(/[,၊]/).map((t) => t.trim()).filter(Boolean);
      continue;
    }

    const ansMatch = ANSWER_LINE_RE.exec(line);
    if (ansMatch) {
      rawAnswer = (ansMatch[1] ?? '').trim();
      section = 'answer';
      continue;
    }

    const expMatch = EXPLANATION_LINE_RE.exec(line);
    if (expMatch) {
      const firstExp = (expMatch[1] ?? '').trim();
      if (firstExp) explanationLines.push(firstExp);
      section = 'explanation';
      continue;
    }

    const choice = section === 'prompt' || section === 'choices' ? parseChoiceLine(line) : null;
    if (choice) {
      rawChoices.push({ text: normalizeMathDelimiters(choice.text), isCorrect: choice.isCorrect });
      section = 'choices';
      continue;
    }

    if (section === 'explanation') {
      explanationLines.push(trimmed);
    } else if (section === 'prompt') {
      promptLines.push(trimmed);
    } else if (section === 'choices' && rawChoices.length) {
      const last = rawChoices[rawChoices.length - 1]!;
      last.text = normalizeMathDelimiters(`${last.text} ${trimmed}`.trim());
    } else {
      promptLines.push(trimmed);
    }
  }

  const prompt = normalizeMathDelimiters(promptLines.join('\n').trim());
  const explanation = normalizeMathDelimiters(explanationLines.join('\n').trim());
  const answer = normalizeMathDelimiters(rawAnswer.trim());
  const warnings: BulkWarning[] = [];

  if (rawChoices.length >= 2) {
    let options = rawChoices;
    if (options.length > 8) {
      options = options.slice(0, 8);
      warnings.push('tooManyChoices');
    }

    // Check if the 2 choices are True/False values.
    if (options.length === 2) {
      const firstBool = parseBooleanToken(options[0]!.text);
      const secondBool = parseBooleanToken(options[1]!.text);
      if (firstBool !== null && secondBool !== null && firstBool !== secondBool) {
        let trueSelected: boolean | null = null;
        if (answer) {
          const parsedAns = parseBooleanToken(answer);
          if (parsedAns !== null) {
            trueSelected = parsedAns;
          } else {
            const { indices } = resolveAnswerIndices(answer, options);
            if (indices.length === 1) {
              trueSelected = indices[0] === 0 ? firstBool : secondBool;
            }
          }
        }
        if (trueSelected === null) {
          const markedIdx = options.findIndex((o) => o.isCorrect);
          if (markedIdx >= 0) trueSelected = markedIdx === 0 ? firstBool : secondBool;
        }
        if (trueSelected === null) {
          warnings.push('missingAnswer');
          trueSelected = true;
        }
        return {
          id: newBulkCardId(),
          effectiveType: 'TRUE_FALSE',
          prompt,
          options: TRUE_FALSE_CANONICAL.map((text, index) => ({ text, isCorrect: (index === 0) === trueSelected })),
          blankAnswer: '',
          explanation,
          difficulty,
          subsection,
          tags,
          image: null,
          explanationImage: null,
          warnings,
        };
      }
    }

    // Apply Answer: resolution on top of any inline markers.
    if (answer) {
      const { indices, unmatched } = resolveAnswerIndices(answer, options);
      for (const idx of indices) {
        if (options[idx]) options[idx]!.isCorrect = true;
      }
      if (unmatched && indices.length === 0) warnings.push('unmatchedAnswer');
    }

    const correctCount = options.filter((o) => o.isCorrect).length;
    let effectiveType: BulkEffectiveType;
    if (correctCount >= 2) {
      effectiveType = 'MULTIPLE_CHOICE';
    } else if (correctCount === 1) {
      effectiveType = 'SINGLE_CHOICE';
    } else {
      effectiveType = defaultType === 'MULTIPLE_CHOICE' ? 'MULTIPLE_CHOICE' : 'SINGLE_CHOICE';
      warnings.push('missingAnswer');
    }

    return {
      id: newBulkCardId(),
      effectiveType,
      prompt,
      options,
      blankAnswer: '',
      explanation,
      difficulty,
      subsection,
      tags,
      image: null,
      explanationImage: null,
      warnings,
    };
  }

  // Stray single choice line gets merged back into prompt if there was no full choice list.
  const fullPrompt =
    rawChoices.length === 1
      ? normalizeMathDelimiters([prompt, rawChoices[0]!.text].filter(Boolean).join('\n'))
      : prompt;

  if (answer) {
    const boolVal = parseBooleanToken(answer);
    if (boolVal !== null && (defaultType === 'TRUE_FALSE' || !fullPrompt.includes('____'))) {
      return {
        id: newBulkCardId(),
        effectiveType: 'TRUE_FALSE',
        prompt: fullPrompt,
        options: TRUE_FALSE_CANONICAL.map((text, index) => ({ text, isCorrect: (index === 0) === boolVal })),
        blankAnswer: '',
        explanation,
        difficulty,
        subsection,
        tags,
        image: null,
        explanationImage: null,
        warnings,
      };
    }

    return {
      id: newBulkCardId(),
      effectiveType: 'FILL_BLANK',
      prompt: fullPrompt,
      options: [],
      blankAnswer: answer,
      explanation,
      difficulty,
      subsection,
      tags,
      image: null,
      explanationImage: null,
      warnings,
    };
  }

  // No choices and no Answer line: keep the block as a card with clear warnings so nothing is dropped.
  warnings.push('missingAnswer');
  if (defaultType === 'SINGLE_CHOICE' || defaultType === 'MULTIPLE_CHOICE') {
    warnings.push('missingChoices');
  }
  const fallback = createEmptyBulkCard(defaultType);
  return {
    ...fallback,
    prompt: fullPrompt,
    explanation,
    difficulty,
    subsection,
    tags,
    warnings,
  };
}

export function parseBulkQuestionsText(raw: string, opts: ParseBulkOptions): BulkCardDraft[] {
  const normalized = raw.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];

  const nonEmptyLines = normalized.split('\n').filter((line) => line.trim().length > 0);

  // Compact 1-line mode for Fill-in-the-Blank or True/False lists (tab or " :: " separated).
  if (
    (opts.defaultType === 'FILL_BLANK' || opts.defaultType === 'TRUE_FALSE') &&
    !nonEmptyLines.some(isChoiceLine) &&
    nonEmptyLines.some((line) => line.includes('\t') || line.includes(' :: '))
  ) {
    const compactCards: BulkCardDraft[] = [];
    for (const line of nonEmptyLines) {
      if (SEPARATOR_LINE_RE.test(line)) continue;
      const parsed = parseCompactLine(line, opts.defaultType);
      if (parsed) {
        compactCards.push(parsed);
      } else {
        compactCards.push(parseSingleBlock([line], opts.defaultType));
      }
    }
    return compactCards;
  }

  const blocks = splitIntoBlocks(normalized);
  return blocks.map((lines) => parseSingleBlock(lines, opts.defaultType));
}
