import { describe, expect, it } from 'vitest';
import {
  ALL_CURRICULUM_SUBJECTS,
  COMMON_CURRICULUM_SUBJECTS,
  allowedApplicabilities,
  allowedCurriculumSubjects,
  applicabilityFor,
  curriculumInput,
  subjectMatchesCurriculum,
} from '../src/curriculum';
import { inferCurriculumSubject, inferGrade } from '../prisma/backfill-curriculum';

describe('curriculum policy rules', () => {
  it('derives applicability for common and elective subjects', () => {
    for (const common of COMMON_CURRICULUM_SUBJECTS) {
      expect(applicabilityFor(common)).toBe('COMMON');
    }
    expect(applicabilityFor('BIOLOGY')).toBe('BIO');
    expect(applicabilityFor('ECONOMICS')).toBe('ECO');
  });

  it('grants exactly 6 subjects per combination and keeps Biology/Economics exclusive', () => {
    const bio = allowedCurriculumSubjects('BIO');
    const eco = allowedCurriculumSubjects('ECO');
    expect(bio).toHaveLength(6);
    expect(eco).toHaveLength(6);
    expect(bio).toContain('BIOLOGY');
    expect(bio).not.toContain('ECONOMICS');
    expect(eco).toContain('ECONOMICS');
    expect(eco).not.toContain('BIOLOGY');
    expect(ALL_CURRICULUM_SUBJECTS).toHaveLength(7);
  });

  it('checks subject eligibility by grade and applicability', () => {
    const g11Bio = { schoolGrade: 'G11' as const, subjectCombination: 'BIO' as const };
    const g11Eco = { schoolGrade: 'G11' as const, subjectCombination: 'ECO' as const };

    expect(allowedApplicabilities('BIO')).toEqual(['COMMON', 'BIO']);
    expect(allowedApplicabilities('ECO')).toEqual(['COMMON', 'ECO']);

    expect(subjectMatchesCurriculum({ schoolGrade: 'G11', applicability: 'COMMON' }, g11Bio)).toBe(true);
    expect(subjectMatchesCurriculum({ schoolGrade: 'G11', applicability: 'COMMON' }, g11Eco)).toBe(true);
    expect(subjectMatchesCurriculum({ schoolGrade: 'G11', applicability: 'BIO' }, g11Bio)).toBe(true);
    expect(subjectMatchesCurriculum({ schoolGrade: 'G11', applicability: 'BIO' }, g11Eco)).toBe(false);
    expect(subjectMatchesCurriculum({ schoolGrade: 'G11', applicability: 'ECO' }, g11Eco)).toBe(true);
    expect(subjectMatchesCurriculum({ schoolGrade: 'G10', applicability: 'COMMON' }, g11Bio)).toBe(false);
    expect(subjectMatchesCurriculum({ schoolGrade: null, applicability: null }, g11Bio)).toBe(false);
    expect(subjectMatchesCurriculum({ schoolGrade: null, applicability: null }, null, true)).toBe(false);
    expect(subjectMatchesCurriculum({ schoolGrade: null, applicability: null }, null, false)).toBe(true);
  });

  it('validates curriculum input strictly', () => {
    expect(curriculumInput.parse({ schoolGrade: 'G10', subjectCombination: 'BIO' })).toEqual({
      schoolGrade: 'G10',
      subjectCombination: 'BIO',
    });
    expect(() => curriculumInput.parse({ schoolGrade: 'G9', subjectCombination: 'BIO' })).toThrow();
    expect(() => curriculumInput.parse({ schoolGrade: 'G12', subjectCombination: 'ARTS' })).toThrow();
  });

  it('infers grade and curriculum subject for backfill', () => {
    expect(inferGrade('Grade 11 Physics')).toBe('G11');
    expect(inferGrade('12')).toBe('G12');
    expect(inferGrade('၁၀ တန်း သင်္ချာ')).toBe('G10');
    expect(inferGrade('Unknown')).toBeNull();

    expect(inferCurriculumSubject('Grade 10 Mathematics')).toBe('MATHEMATICS');
    expect(inferCurriculumSubject('သင်္ချာ')).toBe('MATHEMATICS');
    expect(inferCurriculumSubject('Biology')).toBe('BIOLOGY');
    expect(inferCurriculumSubject('Economics')).toBe('ECONOMICS');
    expect(inferCurriculumSubject('Chemistry')).toBe('CHEMISTRY');
    expect(inferCurriculumSubject('Physics')).toBe('PHYSICS');
    expect(inferCurriculumSubject('English')).toBe('ENGLISH');
    expect(inferCurriculumSubject('Myanmar')).toBe('MYANMAR');
  });
});
