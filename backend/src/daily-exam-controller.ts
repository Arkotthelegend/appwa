import {
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Param,
  Post,
  Put,
  Query,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { AuthGuard, CurrentUser, PermissionGuard, Requires, type Identity } from './auth';
import { CompetitionRateLimit, rankingPhotosHeader } from './competition-controller';
import { ENV, type Environment } from './config';
import { BodyContract, examSubmitInput, id, read } from './contracts';
import { DailyExamService } from './daily-exam';
import { DailyExamAdmin } from './daily-exam-admin';
import {
  dailyExamCancelInput,
  dailyExamConfigInput,
  dailyExamHistoryQuery,
  dailyExamInvalidateInput,
  dailyExamLeaderboardQuery,
  dailyExamPreviewInput,
  dailyExamReadinessQuery,
  dailyExamResultQuery,
} from './daily-exam-rules';
import { DailyExamScheduler } from './daily-exam-scheduler';
import { permissions } from './permissions';

const pageQuery = z.strictObject({
  limit: z.string().regex(/^\d{1,3}$/).transform(Number).pipe(z.number().int().min(1).max(100)).default(21),
  offset: z.string().regex(/^\d{1,6}$/).transform(Number).pipe(z.number().int().min(0).max(5000)).default(0),
});

@ApiTags('daily-exam')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('v1/daily-exam')
export class DailyExamController {
  constructor(
    @Inject(DailyExamService) private readonly dailyExam: DailyExamService,
    @Inject(CompetitionRateLimit) private readonly rate: CompetitionRateLimit,
  ) {}

  @Get('today')
  today(@CurrentUser() user: Identity) {
    this.rate.check(user.id);
    return this.dailyExam.getToday(user.id);
  }

  @Post('enter')
  enter(@CurrentUser() user: Identity) {
    this.rate.check(user.id, 'write');
    return this.dailyExam.enter(user.id, user.displayName);
  }

  @Post('submit')
  @BodyContract(examSubmitInput, false)
  submit(@CurrentUser() user: Identity, @Body() body?: unknown) {
    this.rate.check(user.id, 'exam');
    const { expectedAnswers, answers } = read(examSubmitInput, body ?? {});
    return this.dailyExam.submit(user.id, expectedAnswers, answers);
  }

  @Get('result')
  result(@CurrentUser() user: Identity, @Query() query: unknown) {
    this.rate.check(user.id);
    return this.dailyExam.getResult(user.id, read(dailyExamResultQuery, query).day);
  }

  @Get('leaderboard')
  leaderboard(
    @CurrentUser() user: Identity,
    @Query() query: unknown,
    @Headers(rankingPhotosHeader) includePhotos?: string,
  ) {
    this.rate.check(user.id);
    return this.dailyExam.getLeaderboard(user.id, read(dailyExamLeaderboardQuery, query), includePhotos === 'true');
  }

  @Get('history')
  history(@CurrentUser() user: Identity, @Query() query: unknown) {
    this.rate.check(user.id);
    const { limit, offset } = read(dailyExamHistoryQuery, query);
    return this.dailyExam.getHistory(user.id, limit, offset);
  }
}

@ApiTags('admin daily-exam')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('v1/admin/daily-exam')
export class DailyExamAdminController {
  constructor(@Inject(DailyExamAdmin) private readonly admin: DailyExamAdmin) {}

  @Get('overview')
  @Requires(permissions.competition)
  overview(@Query() query: unknown) {
    const { limit } = read(pageQuery, query);
    return this.admin.getOverview(limit);
  }

  @Get('config')
  @Requires(permissions.competition)
  config() {
    return this.admin.getConfig();
  }

  @Put('config')
  @Requires(permissions.competition)
  @BodyContract(dailyExamConfigInput)
  updateConfig(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.admin.updateConfig(user.id, read(dailyExamConfigInput, body));
  }

  @Post('preview')
  @Requires(permissions.competition)
  @BodyContract(dailyExamPreviewInput)
  preview(@Body() body: unknown) {
    return this.admin.preview(read(dailyExamPreviewInput, body));
  }

  @Get('readiness')
  @Requires(permissions.competition)
  readiness(@Query() query: unknown) {
    const { questionCount, day } = read(dailyExamReadinessQuery, query);
    return this.admin.readiness(questionCount, day);
  }

  @Get('occurrences')
  @Requires(permissions.competition)
  occurrences(@Query() query: unknown) {
    const { limit, offset } = read(pageQuery, query);
    return this.admin.listOccurrences(limit, offset);
  }

  @Get('occurrences/:occurrenceId/results')
  @Requires(permissions.competition)
  results(@Param('occurrenceId') occurrenceId: string, @Query() query: unknown) {
    const { limit, offset } = read(pageQuery, query);
    return this.admin.occurrenceResults(read(id, occurrenceId), limit, offset);
  }

  @Post('occurrences/:occurrenceId/retry')
  @Requires(permissions.competition)
  retry(@CurrentUser() user: Identity, @Param('occurrenceId') occurrenceId: string) {
    return this.admin.retryOccurrence(user.id, read(id, occurrenceId));
  }

  @Post('occurrences/:occurrenceId/cancel')
  @Requires(permissions.competition)
  @BodyContract(dailyExamCancelInput)
  cancel(
    @CurrentUser() user: Identity,
    @Param('occurrenceId') occurrenceId: string,
    @Body() body: unknown,
  ) {
    return this.admin.cancelOccurrence(user.id, read(id, occurrenceId), read(dailyExamCancelInput, body).reason);
  }

  @Post('entries/:entryId/invalidate')
  @Requires(permissions.competition)
  @BodyContract(dailyExamInvalidateInput)
  invalidate(
    @CurrentUser() user: Identity,
    @Param('entryId') entryId: string,
    @Body() body: unknown,
  ) {
    return this.admin.invalidateEntry(user.id, read(id, entryId), read(dailyExamInvalidateInput, body).reason);
  }

  @Get('runs')
  @Requires(permissions.competition)
  runs() {
    return this.admin.listRuns();
  }

  @Post('run-now')
  @Requires(permissions.competition)
  runNow(@CurrentUser() user: Identity) {
    return this.admin.runNow(user.id);
  }
}

@ApiTags('internal')
@Controller('v1/internal/daily-exam')
export class DailyExamSchedulerController {
  constructor(
    @Inject(DailyExamScheduler) private readonly scheduler: DailyExamScheduler,
    @Inject(ENV) private readonly env: Environment,
  ) {}

  @Post('tick')
  tick(@Headers('authorization') authorization?: string) {
    const expected = this.env.DAILY_EXAM_SCHEDULER_SECRET;
    if (!expected) {
      throw new UnauthorizedException('Daily Exam scheduler secret is not configured');
    }
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
    const expectedBuf = Buffer.from(expected, 'utf8');
    const actualBuf = Buffer.from(token, 'utf8');
    if (expectedBuf.length !== actualBuf.length || !timingSafeEqual(expectedBuf, actualBuf)) {
      throw new UnauthorizedException('Invalid scheduler credentials');
    }
    return this.scheduler.tick('SCHEDULER');
  }
}
