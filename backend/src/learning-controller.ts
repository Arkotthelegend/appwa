import { gzipSync } from 'node:zlib';
import { Body, Controller, Delete, Get, Header, Headers, Inject, Param, Post, Put, Query, Res, StreamableFile, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AuthGuard, CurrentUser, type Identity } from './auth';
import { CompetitionRateLimit } from './competition-controller';
import {
  activeQuery, BodyContract, bookmarkInput, collectionInput, collectionQuery, countQuery, examAnswerInput,
  examInput, examSubmitInput, id, practiceCommitInput, practicePoolQuery, read, topicQuery,
} from './contracts';
import { Curriculum } from './curriculum';
import { Database } from './database';
import { available, practicePool, topics } from './learning-catalog';
import { LearningProgress } from './learning-progress';
import { LearningSessions } from './learning-sessions';
import { Practice } from './practice';
import { pageQuery } from './workflow-contracts';
import { Membership } from './membership';
import { cancellation } from './payment-contracts';

@ApiTags('learning')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('v1')
export class LearningController {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(Practice) private readonly practice: Practice,
    @Inject(LearningSessions) private readonly sessions: LearningSessions,
    @Inject(LearningProgress) private readonly progress: LearningProgress,
    @Inject(CompetitionRateLimit) private readonly rate: CompetitionRateLimit,
    @Inject(Membership) private readonly membership: Membership,
    @Inject(Curriculum) private readonly curriculum: Curriculum,
  ) {}

  @Get('subjects/:id/topics')
  @ApiQuery({ name: 'bank', required: false, enum: ['CURRENT', 'PAST'] })
  topics(@CurrentUser() user: Identity, @Param('id') subjectId: string, @Query() query: unknown) {
    return topics(this.db, user.id, read(id, subjectId), this.curriculum, read(topicQuery, query).bank);
  }

  @Get('questions/available-count')
  @ApiQuery({ name: 'bank', required: false, enum: ['CURRENT', 'PAST'] })
  @ApiQuery({ name: 'quizType', required: false, enum: ['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'FILL_BLANK'] })
  @ApiQuery({ name: 'subsection', required: false, type: String })
  @ApiQuery({ name: 'subjectId', type: String })
  @ApiQuery({ name: 'topicIds', type: String, required: false, description: 'Comma-separated topic UUIDs' })
  @ApiQuery({ name: 'difficulties', type: String, required: false, description: 'Comma-separated EASY, MEDIUM, HARD' })
  async available(@CurrentUser() user: Identity, @Query() query: unknown) {
    return { count: await available(this.db, user.id, read(countQuery, query), this.curriculum) };
  }

  @Get('membership')
  membershipStatus(@CurrentUser() user: Identity) { return this.membership.status(user.id); }

  @Post('membership/offline')
  @BodyContract(cancellation)
  reserveOffline(@CurrentUser() user: Identity, @Body() body: unknown) {
    this.rate.check(user.id, 'write');
    read(cancellation, body);
    return this.membership.reserveOffline();
  }

  @Get('learning/active')
  @ApiQuery({ name: 'mode', enum: ['PRACTICE', 'EXAM'] })
  active(@CurrentUser() user: Identity, @Query() query: unknown) {
    return this.sessions.active(user.id, read(activeQuery, query).mode);
  }

  @Get('practice/pool')
  @Header('Vary', 'Accept-Encoding')
  @ApiQuery({ name: 'subjectId', type: String })
  @ApiQuery({ name: 'topicId', type: String })
  @ApiQuery({ name: 'bank', required: false, enum: ['CURRENT', 'PAST'] })
  @ApiQuery({ name: 'quizType', required: false, enum: ['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'FILL_BLANK'] })
  @ApiQuery({ name: 'subsection', required: false, type: String })
  @ApiQuery({ name: 'knownVersion', required: false, type: String })
  async pool(
    @CurrentUser() user: Identity, @Query() query: unknown,
    @Headers('accept-encoding') encoding: string | undefined, @Res({ passthrough: true }) response: Response,
  ) {
    this.rate.check(user.id, 'read');
    const payload = await practicePool(this.db, user.id, read(practicePoolQuery, query), this.curriculum);
    const body = Buffer.from(JSON.stringify(payload));
    const gzip = (encoding ?? '').split(',').some((entry) => {
      const [name, ...params] = entry.trim().toLowerCase().split(';');
      return name === 'gzip' && !params.some((param) => /^\s*q\s*=\s*0(?:\.0+)?\s*$/.test(param));
    });
    if (gzip) response.setHeader('Content-Encoding', 'gzip');
    return new StreamableFile(gzip ? gzipSync(body) : body, { type: 'application/json' });
  }

  @Post('practice/sessions/commit')
  @BodyContract(practiceCommitInput)
  @ApiOperation({ summary: 'Commit a locally graded practice session in one transaction' })
  commitPractice(@CurrentUser() user: Identity, @Body() body: unknown) {
    this.rate.check(user.id, 'write');
    return this.sessions.commitPractice(user.id, read(practiceCommitInput, body));
  }

  @Get('practice/sessions/:id/state')
  practiceState(@CurrentUser() user: Identity, @Param('id') sessionId: string) {
    return this.sessions.state(user.id, read(id, sessionId), 'PRACTICE');
  }

  @Post('practice/sessions/:id/complete')
  complete(@CurrentUser() user: Identity, @Param('id') sessionId: string) {
    return this.sessions.completePractice(user.id, read(id, sessionId));
  }

  @Get('practice/sessions/:id/result')
  practiceResult(@CurrentUser() user: Identity, @Param('id') sessionId: string) {
    return this.sessions.result(user.id, read(id, sessionId), 'PRACTICE');
  }

  @Post('exams')
  @BodyContract(examInput)
  @ApiOperation({ summary: 'Start or resume an idempotent timed exam' })
  startExam(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.sessions.startExam(user.id, read(examInput, body));
  }

  @Get('exams/:id')
  examState(@CurrentUser() user: Identity, @Param('id') sessionId: string) {
    return this.sessions.state(user.id, read(id, sessionId), 'EXAM');
  }

  @Put('exams/:id/answers/:itemId')
  @BodyContract(examAnswerInput)
  @ApiOperation({ summary: 'Save selections and review mark for a session item' })
  examAnswer(@CurrentUser() user: Identity, @Param('id') sessionId: string, @Param('itemId') itemId: string, @Body() body: unknown) {
    this.rate.check(user.id, 'exam');
    return this.sessions.saveExamAnswer(user.id, read(id, sessionId), read(id, itemId), read(examAnswerInput, body));
  }

  @Post('exams/:id/submit')
  @BodyContract(examSubmitInput, false)
  submitExam(@CurrentUser() user: Identity, @Param('id') sessionId: string, @Body() body: unknown) {
    this.rate.check(user.id, 'exam');
    const { expectedAnswers, answers } = read(examSubmitInput, body ?? {});
    return this.sessions.submitExam(user.id, read(id, sessionId), expectedAnswers, answers);
  }

  @Get('exams/:id/result')
  examResult(@CurrentUser() user: Identity, @Param('id') sessionId: string) {
    return this.sessions.result(user.id, read(id, sessionId), 'EXAM');
  }

  @Get('progress/summary')
  summary(@CurrentUser() user: Identity) { return this.progress.summary(user.id); }

  @Get('progress/subjects')
  subjects(@CurrentUser() user: Identity) { return this.progress.breakdown(user.id, 'subject'); }

  @Get('progress/topics')
  topicProgress(@CurrentUser() user: Identity) { return this.progress.breakdown(user.id, 'topic'); }

  @Get('progress/history')
  @ApiQuery({ name: 'after', required: false, type: String })
  history(@CurrentUser() user: Identity, @Query() query: unknown) {
    return this.progress.history(user.id, read(pageQuery, query).after);
  }

  @Get('bookmarks')
  @ApiQuery({ name: 'subjectId', required: false, type: String })
  @ApiQuery({ name: 'after', required: false, type: String })
  bookmarks(@CurrentUser() user: Identity, @Query() query: unknown) {
    return this.progress.collection(user.id, read(collectionQuery, query), false);
  }

  @Post('bookmarks')
  @BodyContract(bookmarkInput)
  bookmark(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.progress.bookmark(user.id, read(bookmarkInput, body).questionId);
  }

  @Delete('bookmarks/:id')
  removeBookmark(@CurrentUser() user: Identity, @Param('id') questionId: string) {
    return this.progress.removeBookmark(user.id, read(id, questionId));
  }

  @Post('bookmarks/sessions')
  @BodyContract(collectionInput)
  bookmarkSession(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.practice.startConfigured(user.id, read(collectionInput, body), 'BOOKMARKS');
  }

  @Get('review/wrong-answers')
  @ApiQuery({ name: 'subjectId', required: false, type: String })
  @ApiQuery({ name: 'topicId', required: false, type: String })
  @ApiQuery({ name: 'after', required: false, type: String })
  wrongAnswers(@CurrentUser() user: Identity, @Query() query: unknown) {
    return this.progress.collection(user.id, read(collectionQuery, query), true);
  }

  @Post('review/sessions')
  @BodyContract(collectionInput)
  reviewSession(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.practice.startConfigured(user.id, read(collectionInput, body), 'REVIEW');
  }
}
