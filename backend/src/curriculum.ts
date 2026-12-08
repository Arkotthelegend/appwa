import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  CurriculumApplicability,
  CurriculumSubject,
  Prisma,
  SchoolGrade,
  SubjectCombination,
} from '@prisma/client';
import { z } from 'zod';
import { ENV, type Environment } from './config';
import { Database } from './database';
import { LearningClock } from './learning-clock';

export const SCHOOL_GRADES = ['G10', 'G11', 'G12'] as const;
export const SUBJECT_COMBINATIONS = ['BIO', 'ECO'] as const;
export const COMMON_CURRICULUM_SUBJECTS = [
  'MYANMAR',
  'ENGLISH',
  'MATHEMATICS',
  'PHYSICS',
  'CHEMISTRY',
] as const;
export const ALL_CURRICULUM_SUBJECTS = [
  'MYANMAR',
  'ENGLISH',
  'MATHEMATICS',
  'PHYSICS',
  'CHEMISTRY',
  'BIOLOGY',
  'ECONOMICS',
] as const;

export type LearnerCurriculumProfile = {
  schoolGrade: SchoolGrade;
  subjectCombination: SubjectCombination;
};

export const curriculumInput = z.strictObject({
  schoolGrade: z.enum(SCHOOL_GRADES),
  subjectCombination: z.enum(SUBJECT_COMBINATIONS),
});

export type CurriculumInput = z.infer<typeof curriculumInput>;

export function applicabilityFor(subject: CurriculumSubject): CurriculumApplicability {
  if (subject === 'BIOLOGY') return 'BIO';
  if (subject === 'ECONOMICS') return 'ECO';
  return 'COMMON';
}

export function allowedApplicabilities(combination: SubjectCombination): CurriculumApplicability[] {
  return ['COMMON', combination];
}

export function allowedCurriculumSubjects(combination: SubjectCombination): CurriculumSubject[] {
  return [
    ...COMMON_CURRICULUM_SUBJECTS,
    combination === 'BIO' ? 'BIOLOGY' : 'ECONOMICS',
  ];
}

export function subjectMatchesCurriculum(
  subject: { schoolGrade: SchoolGrade | null; applicability: CurriculumApplicability | null },
  profile: LearnerCurriculumProfile | null,
  curriculumRequired = true,
): boolean {
  if (!profile) return !curriculumRequired;
  if (!subject.schoolGrade || !subject.applicability) return false;
  return (
    subject.schoolGrade === profile.schoolGrade &&
    (subject.applicability === 'COMMON' || subject.applicability === profile.subjectCombination)
  );
}

@Injectable()
export class Curriculum {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(LearningClock) private readonly clock: LearningClock,
    @Inject(ENV) private readonly env: Environment,
  ) {}

  get required(): boolean {
    return this.env.CURRICULUM_REQUIRED;
  }

  async getProfile(tx: Prisma.TransactionClient, userId: string) {
    const user = await tx.appUser.findUnique({
      where: { id: userId },
      select: {
        schoolGrade: true,
        subjectCombination: true,
        curriculumUpdatedAt: true,
      },
    });
    return {
      schoolGrade: user?.schoolGrade ?? null,
      subjectCombination: user?.subjectCombination ?? null,
      curriculumUpdatedAt: user?.curriculumUpdatedAt ?? null,
      curriculumRequired: this.required,
    };
  }

  async resolveProfile(tx: Prisma.TransactionClient, userId: string): Promise<LearnerCurriculumProfile | null> {
    const user = await tx.appUser.findUnique({
      where: { id: userId },
      select: { schoolGrade: true, subjectCombination: true },
    });
    if (user?.schoolGrade && user?.subjectCombination) {
      return {
        schoolGrade: user.schoolGrade,
        subjectCombination: user.subjectCombination,
      };
    }
    return null;
  }

  async requireProfile(tx: Prisma.TransactionClient, userId: string): Promise<LearnerCurriculumProfile | null> {
    const profile = await this.resolveProfile(tx, userId);
    if (!profile && this.required) {
      throw new ConflictException({
        code: 'PROFILE_REQUIRED',
        message: 'Choose your grade and subject combination before starting learning activities.',
      });
    }
    return profile;
  }

  subjectWhereFor(profile: LearnerCurriculumProfile | null): Prisma.SubjectWhereInput {
    if (!profile) return {};
    return {
      schoolGrade: profile.schoolGrade,
      applicability: { in: allowedApplicabilities(profile.subjectCombination) },
    };
  }

  subjectSqlFor(alias: Prisma.Sql, profile: LearnerCurriculumProfile | null): Prisma.Sql {
    if (!profile) return Prisma.sql`TRUE`;
    return Prisma.sql`(
      ${alias}."schoolGrade" = ${profile.schoolGrade}::"SchoolGrade"
      AND ${alias}."applicability" IN ('COMMON'::"CurriculumApplicability", ${profile.subjectCombination}::"CurriculumApplicability")
    )`;
  }

  async assertSubjectEligible(tx: Prisma.TransactionClient, userId: string, subjectId: string) {
    const profile = await this.requireProfile(tx, userId);
    const subject = await tx.subject.findUnique({
      where: { id: subjectId },
      select: { id: true, name: true, schoolGrade: true, curriculumSubject: true, applicability: true },
    });
    if (!subject) throw new NotFoundException('Subject not found');
    if (!subjectMatchesCurriculum(subject, profile, this.required)) {
      throw new ForbiddenException({
        code: 'CURRICULUM_FORBIDDEN',
        message: 'This subject is not part of your selected grade and subject combination.',
      });
    }
    return subject;
  }

  async assertTopicEligible(tx: Prisma.TransactionClient, userId: string, topicId: string) {
    const profile = await this.requireProfile(tx, userId);
    const topic = await tx.topic.findUnique({
      where: { id: topicId },
      select: {
        id: true,
        name: true,
        subjectId: true,
        subject: { select: { id: true, name: true, schoolGrade: true, curriculumSubject: true, applicability: true } },
      },
    });
    if (!topic) throw new NotFoundException('Topic not found');
    if (!subjectMatchesCurriculum(topic.subject, profile, this.required)) {
      throw new ForbiddenException({
        code: 'CURRICULUM_FORBIDDEN',
        message: 'This topic is not part of your selected grade and subject combination.',
      });
    }
    return topic;
  }

  async assertQuestionEligible(tx: Prisma.TransactionClient, userId: string, questionId: string) {
    const profile = await this.requireProfile(tx, userId);
    const question = await tx.question.findUnique({
      where: { id: questionId },
      select: {
        id: true,
        rankedOnly: true,
        topic: {
          select: {
            subject: { select: { schoolGrade: true, applicability: true } },
          },
        },
        publishedRevision: {
          select: {
            topic: {
              select: {
                subject: { select: { schoolGrade: true, applicability: true } },
              },
            },
          },
        },
      },
    });
    if (!question || question.rankedOnly) throw new NotFoundException('Question not found');
    const subject = question.publishedRevision?.topic.subject ?? question.topic.subject;
    if (!subjectMatchesCurriculum(subject, profile, this.required)) {
      throw new ForbiddenException({
        code: 'CURRICULUM_FORBIDDEN',
        message: 'This question is not part of your selected grade and subject combination.',
      });
    }
  }

  async updateProfile(userId: string, input: CurriculumInput) {
    return this.db.serializable(async (tx) => {
      const now = await this.clock.now(tx);
      const activeExam = await tx.practiceSession.findFirst({
        where: {
          userId,
          mode: 'EXAM',
          completedAt: null,
          deadline: { gt: now },
        },
        select: { id: true },
      });
      if (activeExam) {
        throw new ConflictException({
          code: 'ACTIVE_EXAM_EXISTS',
          message: 'Finish your active exam before changing your grade or subject combination.',
        });
      }

      const updated = await tx.appUser.update({
        where: { id: userId },
        data: {
          schoolGrade: input.schoolGrade,
          subjectCombination: input.subjectCombination,
          curriculumUpdatedAt: now,
        },
        select: {
          schoolGrade: true,
          subjectCombination: true,
          curriculumUpdatedAt: true,
        },
      });

      return {
        ...updated,
        curriculumRequired: this.required,
        allowedSubjects: allowedCurriculumSubjects(input.subjectCombination),
      };
    });
  }
}
