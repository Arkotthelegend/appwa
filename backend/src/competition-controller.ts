import { BadRequestException, Body, Controller, Get, Headers, HttpException, Inject, Injectable, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { AuthGuard, CurrentUser, type Identity, PermissionGuard, Requires } from './auth';
import { CompetitionAdmin } from './competition-admin';
import { CompetitionRankings } from './competition-rankings';
import { CompetitionReconcile } from './competition-reconcile';
import { eventInput, listQuery, meQuery, rankingQuery, reasonInput, seasonInput } from './competition-rules';
import { Competitions } from './competitions';
import { BodyContract, id, read } from './contracts';
import { convertItem } from './github-import-content';
import { permissions } from './permissions';
import { Questions } from './questions';
import { questionInput } from './workflow-contracts';

@Injectable()
export class CompetitionRateLimit {
  private minute = 0;
  private readonly counts = new Map<string, number>();

  check(userId: string, action: 'read' | 'write' | 'exam' = 'read') {
    const minute = Math.floor(Date.now() / 60_000);
    if (minute !== this.minute) {
      this.minute = minute;
      this.counts.clear();
    }
    const key = action + ':' + userId;
    const count = this.counts.get(key) ?? 0;
    if (count >= (action === 'write' ? 24 : 180) || (count === 0 && this.counts.size >= 16384)) {
      throw new HttpException('Too many requests. Retry shortly.', 429);
    }
    this.counts.set(key, count + 1);
  }
}

const seasonQuery = z.strictObject({ seasonId: id.optional() });
const candidateQuery = listQuery.omit({ seasonId: true }).extend({ subjectId: id, topicId: id.optional(), q: z.string().trim().max(120).optional() });
const rankedImport = z.union([
  z.strictObject({ questions: z.array(questionInput).min(1).max(20) }),
  z.strictObject({ topicId: id, questions: z.array(z.record(z.string(), z.unknown())).min(1).max(20) }),
]);
export const rankingPhotosHeader = 'X-Reed-Ranking-Photos';

@ApiTags('competitions')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('v1')
export class CompetitionController {
  constructor(
    @Inject(Competitions) private readonly competitions: Competitions,
    @Inject(CompetitionRankings) private readonly rankings: CompetitionRankings,
    @Inject(CompetitionReconcile) private readonly reconcile: CompetitionReconcile,
    @Inject(CompetitionRateLimit) private readonly rate: CompetitionRateLimit,
  ) {}

  @Get('competitions')
  async list(@CurrentUser() user: Identity, @Query() query: unknown) {
    this.rate.check(user.id);
    const { offset } = read(listQuery, query);
    await this.reconcile.next();
    return this.competitions.list(offset);
  }

  @Get('competitions/active')
  async active(@CurrentUser() user: Identity) {
    this.rate.check(user.id);
    await this.reconcile.next();
    return this.competitions.featured(false);
  }

  @Get('competitions/upcoming')
  upcoming(@CurrentUser() user: Identity) {
    this.rate.check(user.id);
    return this.competitions.featured(true);
  }

  @Get('competitions/:id')
  async detail(@CurrentUser() user: Identity, @Param('id') event: string) {
    this.rate.check(user.id);
    const eventId = read(id, event);
    await this.reconcile.next();
    return this.competitions.detail(eventId, user.id);
  }

  @Post('competitions/:id/enter')
  enter(@CurrentUser() user: Identity, @Param('id') event: string) {
    this.rate.check(user.id, 'write');
    return this.competitions.enter(user, read(id, event));
  }

  @Get('competitions/:id/my-entry')
  entry(@CurrentUser() user: Identity, @Param('id') event: string) {
    this.rate.check(user.id);
    return this.competitions.myEntry(user.id, read(id, event));
  }

  @Post('competitions/:id/submit')
  submit(@CurrentUser() user: Identity, @Param('id') event: string) {
    this.rate.check(user.id, 'write');
    return this.competitions.submit(user.id, read(id, event));
  }

  @Get('competitions/:id/result')
  async result(@CurrentUser() user: Identity, @Param('id') event: string) {
    this.rate.check(user.id);
    const eventId = read(id, event);
    await this.reconcile.next();
    return this.competitions.result(user.id, eventId);
  }

  @Get('leaderboards/daily')
  @ApiQuery({ name: 'eventId', required: false, type: String })
  @ApiQuery({ name: 'day', required: false, type: String })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiQuery({ name: 'near', required: false, type: Boolean })
  daily(@CurrentUser() user: Identity, @Query() query: unknown, @Headers(rankingPhotosHeader.toLowerCase()) photos?: string) {
    this.rate.check(user.id);
    return this.rankings.board(user.id, 'daily', read(rankingQuery, query), photos === 'true');
  }

  @Get('leaderboards/weekly')
  @ApiQuery({ name: 'day', required: false, type: String })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiQuery({ name: 'near', required: false, type: Boolean })
  weekly(@CurrentUser() user: Identity, @Query() query: unknown, @Headers(rankingPhotosHeader.toLowerCase()) photos?: string) {
    this.rate.check(user.id);
    return this.rankings.board(user.id, 'weekly', read(rankingQuery, query), photos === 'true');
  }

  @Get('leaderboards/elo')
  @ApiQuery({ name: 'seasonId', required: false, type: String })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiQuery({ name: 'near', required: false, type: Boolean })
  elo(@CurrentUser() user: Identity, @Query() query: unknown, @Headers(rankingPhotosHeader.toLowerCase()) photos?: string) {
    this.rate.check(user.id);
    return this.rankings.board(user.id, 'elo', read(rankingQuery, query), photos === 'true');
  }

  @Get('leaderboards/me')
  @ApiQuery({ name: 'type', enum: ['daily', 'weekly', 'elo'] })
  async myRank(@CurrentUser() user: Identity, @Query() query: unknown) {
    this.rate.check(user.id);
    const { type, ...scope } = read(meQuery, query);
    const { me, status } = await this.rankings.board(user.id, type, { ...scope, limit: 1, near: 'true' });
    return { me, status };
  }

  @Get(['ratings/me', 'competitive-profile/me'])
  profile(@CurrentUser() user: Identity, @Query() query: unknown) {
    this.rate.check(user.id);
    return this.rankings.profile(user.id, read(seasonQuery, query).seasonId);
  }

  @Get('ratings/me/history')
  ratingHistory(@CurrentUser() user: Identity, @Query() query: unknown) {
    this.rate.check(user.id);
    const { offset, seasonId } = read(listQuery, query);
    return this.rankings.ratingHistory(user.id, offset, seasonId);
  }

  @Get('ratings/leagues')
  leagues(@CurrentUser() user: Identity, @Query() query: unknown) {
    this.rate.check(user.id);
    return this.rankings.leagues(read(seasonQuery, query).seasonId);
  }

  @Get('ratings/seasons')
  @ApiQuery({ name: 'offset', required: false, type: Number })
  seasons(@CurrentUser() user: Identity, @Query() query: unknown) {
    this.rate.check(user.id);
    return this.rankings.seasons(read(listQuery, query).offset);
  }

  @Get('competitive-profile/me/history')
  competitionHistory(@CurrentUser() user: Identity, @Query() query: unknown) {
    this.rate.check(user.id);
    const { offset, seasonId } = read(listQuery, query);
    return this.rankings.competitionHistory(user.id, offset, seasonId);
  }
}

@ApiTags('competition administration')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Requires(permissions.competition)
@Controller('v1/admin')
export class CompetitionAdminController {
  constructor(
    @Inject(CompetitionAdmin) private readonly admin: CompetitionAdmin,
    @Inject(CompetitionReconcile) private readonly reconcile: CompetitionReconcile,
    @Inject(CompetitionRateLimit) private readonly rate: CompetitionRateLimit,
    @Inject(Questions) private readonly questions: Questions,
  ) {}

  @Get('competitions')
  list(@CurrentUser() user: Identity, @Query() query: unknown) {
    this.rate.check(user.id);
    return this.admin.list(read(listQuery, query).offset);
  }

  @Get('competitions/seasons')
  seasons(@CurrentUser() user: Identity) {
    this.rate.check(user.id);
    return this.admin.seasons();
  }

  @Post('competitions/seasons')
  @BodyContract(seasonInput)
  season(@CurrentUser() user: Identity, @Body() body: unknown) {
    this.rate.check(user.id, 'write');
    return this.admin.season(user.id, read(seasonInput, body));
  }

  @Get('competitions/candidates')
  @ApiQuery({ name: 'subjectId', type: String })
  @ApiQuery({ name: 'topicId', required: false, type: String })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  candidates(@CurrentUser() user: Identity, @Query() query: unknown) {
    this.rate.check(user.id);
    const { subjectId, offset, q, topicId } = read(candidateQuery, query);
    return this.admin.candidates(subjectId, offset, q, topicId);
  }

  @Get('competitions/:id')
  detail(@CurrentUser() user: Identity, @Param('id') event: string) {
    this.rate.check(user.id);
    return this.admin.detail(read(id, event));
  }

  @Post('competitions/import-questions')
  @Requires(permissions.create)
  @BodyContract(rankedImport)
  importQuestions(@CurrentUser() user: Identity, @Body() body: unknown) {
    this.rate.check(user.id, 'write');
    const input = read(rankedImport, body);
    if (!('topicId' in input)) return this.questions.importRanked(input.questions, user.id);
    const questions = input.questions.map((item, index) => {
      if (!('q' in item)) return read(questionInput, { ...item, topicId: input.topicId });
      const trueFalse = item.type === 'tf' || [true, false, 'true', 'false'].includes(item.c as boolean | string);
      const converted = convertItem(item, trueFalse ? 'true_false' : 'mcq');
      if ('error' in converted) throw new BadRequestException('Question ' + (index + 1) + ': ' + converted.error);
      return { ...converted.input, topicId: input.topicId };
    });
    return this.questions.importRanked(questions, user.id);
  }

  @Post('competitions')
  @BodyContract(eventInput)
  create(@CurrentUser() user: Identity, @Body() body: unknown) {
    this.rate.check(user.id, 'write');
    return this.admin.save(user.id, read(eventInput, body));
  }

  @Patch('competitions/:id')
  @BodyContract(eventInput)
  update(@CurrentUser() user: Identity, @Param('id') event: string, @Body() body: unknown) {
    this.rate.check(user.id, 'write');
    return this.admin.save(user.id, read(eventInput, body), read(id, event));
  }

  @Post('competitions/:id/publish')
  publish(@CurrentUser() user: Identity, @Param('id') event: string) {
    this.rate.check(user.id, 'write');
    return this.admin.publish(user.id, read(id, event));
  }

  @Post('competitions/:id/cancel')
  @BodyContract(reasonInput)
  cancel(@CurrentUser() user: Identity, @Param('id') event: string, @Body() body: unknown) {
    this.rate.check(user.id, 'write');
    return this.admin.cancel(user.id, read(id, event), read(reasonInput, body).reason);
  }

  @Get('competitions/:id/entries')
  entries(@CurrentUser() user: Identity, @Param('id') event: string, @Query() query: unknown) {
    this.rate.check(user.id);
    return this.admin.entries(read(id, event), read(listQuery, query).offset);
  }

  @Get('competitions/:id/audit')
  audit(@CurrentUser() user: Identity, @Param('id') event: string, @Query() query: unknown) {
    this.rate.check(user.id);
    return this.admin.logs(read(id, event), read(listQuery, query).offset);
  }

  @Get('competitions/:id/matches')
  matches(@CurrentUser() user: Identity, @Param('id') event: string, @Query() query: unknown) {
    this.rate.check(user.id);
    return this.admin.matches(read(id, event), read(listQuery, query).offset);
  }

  @Post('competitions/:id/reconcile')
  reconcileEvent(@CurrentUser() user: Identity, @Param('id') event: string) {
    this.rate.check(user.id, 'write');
    return this.reconcile.request(user.id, read(id, event));
  }

  @Post('competition-entries/:id/invalidate')
  @BodyContract(reasonInput)
  invalidate(@CurrentUser() user: Identity, @Param('id') entry: string, @Body() body: unknown) {
    this.rate.check(user.id, 'write');
    return this.admin.invalidate(user.id, read(id, entry), read(reasonInput, body).reason);
  }
}
