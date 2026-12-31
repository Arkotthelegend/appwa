import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  StreamableFile,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { UploadedImage } from './assets';
import { AuthGuard, CurrentUser, type Identity, PermissionGuard, Requires } from './auth';
import { CompetitionRateLimit } from './competition-controller';
import { BodyContract, id, read } from './contracts';
import {
  CustomCompetitions,
  customCompetitionInput,
  customImageMaxUploadBytes,
  customSubmissionInput,
  customSubmissionMaxImages,
  grantRewardInput,
  submissionListQuery,
  submissionReviewInput,
} from './custom-competitions';
import { permissions } from './permissions';

function parseDetailsField(body: unknown): unknown {
  if (body && typeof body === 'object' && 'details' in body && typeof (body as { details?: unknown }).details === 'string') {
    try {
      return JSON.parse((body as { details: string }).details) as unknown;
    } catch {
      throw new BadRequestException('Invalid details JSON payload');
    }
  }
  return body;
}

function streamWebp(image: { bytes: Buffer; mime: string }) {
  return new StreamableFile(image.bytes, { type: image.mime, disposition: 'inline', length: image.bytes.length });
}

function requireSuperadmin(user: Identity) {
  if (!user.superadmin) {
    throw new ForbiddenException('Superadmin access required');
  }
}

@ApiTags('custom competitions')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('v1/custom-competitions')
export class CustomCompetitionController {
  constructor(
    @Inject(CustomCompetitions) private readonly customCompetitions: CustomCompetitions,
    @Inject(CompetitionRateLimit) private readonly rate: CompetitionRateLimit,
  ) {}

  @Get()
  list(@CurrentUser() user: Identity) {
    this.rate.check(user.id);
    return this.customCompetitions.listForLearner(user.id);
  }

  // Static /rewards routes must stay declared above /:id routes.
  @Get('rewards/me')
  myRewards(@CurrentUser() user: Identity) {
    this.rate.check(user.id);
    return this.customCompetitions.learnerRewards(user.id);
  }

  @Post('rewards/:rewardId/seen')
  markRewardSeen(@CurrentUser() user: Identity, @Param('rewardId') rewardId: string) {
    this.rate.check(user.id, 'write');
    return this.customCompetitions.markRewardPopupSeen(user.id, read(id, rewardId));
  }

  @Get(':id')
  detail(@CurrentUser() user: Identity, @Param('id') competitionId: string) {
    this.rate.check(user.id);
    return this.customCompetitions.detailForLearner(user.id, read(id, competitionId));
  }

  @Get(':id/poster')
  @Header('Cache-Control', 'private, max-age=300')
  @ApiProduces('image/webp')
  async poster(@CurrentUser() user: Identity, @Param('id') competitionId: string) {
    this.rate.check(user.id);
    return streamWebp(await this.customCompetitions.learnerPoster(read(id, competitionId)));
  }

  @Post(':id/submit')
  @UseInterceptors(
    FilesInterceptor('images', customSubmissionMaxImages, {
      limits: {
        fileSize: customImageMaxUploadBytes,
        files: customSubmissionMaxImages,
        fields: 2,
        parts: 10,
        fieldSize: 30_000,
      },
    }),
  )
  @ApiConsumes('multipart/form-data', 'application/json')
  submit(
    @CurrentUser() user: Identity,
    @Param('id') competitionId: string,
    @Body() body: unknown,
    @UploadedFiles() files?: UploadedImage[],
  ) {
    this.rate.check(user.id, 'write');
    const payload = read(customSubmissionInput, parseDetailsField(body));
    return this.customCompetitions.submit(user.id, read(id, competitionId), payload, files ?? []);
  }

  @Get(':id/my-submission/images/:imageId')
  @Header('Cache-Control', 'private, max-age=300')
  @ApiProduces('image/webp')
  async mySubmissionImage(
    @CurrentUser() user: Identity,
    @Param('id') competitionId: string,
    @Param('imageId') imageId: string,
  ) {
    this.rate.check(user.id);
    return streamWebp(
      await this.customCompetitions.learnerSubmissionImage(user.id, read(id, competitionId), read(id, imageId)),
    );
  }
}

@ApiTags('custom competition administration')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Requires(permissions.competition)
@Controller('v1/admin/custom-competitions')
export class CustomCompetitionAdminController {
  constructor(
    @Inject(CustomCompetitions) private readonly customCompetitions: CustomCompetitions,
    @Inject(CompetitionRateLimit) private readonly rate: CompetitionRateLimit,
  ) {}

  @Get()
  list(@CurrentUser() user: Identity) {
    requireSuperadmin(user);
    this.rate.check(user.id);
    return this.customCompetitions.adminList(user);
  }

  // Static /submissions routes must stay declared above /:id routes.
  @Get('submissions')
  submissions(@CurrentUser() user: Identity, @Query() query: unknown) {
    requireSuperadmin(user);
    this.rate.check(user.id);
    return this.customCompetitions.adminSubmissions(user, read(submissionListQuery, query));
  }

  @Get('submissions/:submissionId/images/:imageId')
  @Header('Cache-Control', 'private, max-age=300')
  @ApiProduces('image/webp')
  async submissionImage(
    @CurrentUser() user: Identity,
    @Param('submissionId') submissionId: string,
    @Param('imageId') imageId: string,
  ) {
    requireSuperadmin(user);
    this.rate.check(user.id);
    return streamWebp(
      await this.customCompetitions.adminSubmissionImage(user, read(id, submissionId), read(id, imageId)),
    );
  }

  @Patch('submissions/:submissionId/review')
  @BodyContract(submissionReviewInput)
  reviewSubmission(
    @CurrentUser() user: Identity,
    @Param('submissionId') submissionId: string,
    @Body() body: unknown,
  ) {
    requireSuperadmin(user);
    this.rate.check(user.id, 'write');
    return this.customCompetitions.adminReviewSubmission(user, read(id, submissionId), read(submissionReviewInput, body));
  }

  @Put('submissions/:submissionId/reward')
  @BodyContract(grantRewardInput)
  grantReward(
    @CurrentUser() user: Identity,
    @Param('submissionId') submissionId: string,
    @Body() body: unknown,
  ) {
    requireSuperadmin(user);
    this.rate.check(user.id, 'write');
    return this.customCompetitions.adminGrantReward(user, read(id, submissionId), read(grantRewardInput, body));
  }

  @Delete('submissions/:submissionId/reward')
  revokeReward(@CurrentUser() user: Identity, @Param('submissionId') submissionId: string) {
    requireSuperadmin(user);
    this.rate.check(user.id, 'write');
    return this.customCompetitions.adminRevokeReward(user, read(id, submissionId));
  }

  @Post()
  @UseInterceptors(
    FileInterceptor('poster', {
      limits: {
        fileSize: customImageMaxUploadBytes,
        files: 1,
        fields: 1,
        parts: 3,
        fieldSize: 16_000,
      },
    }),
  )
  @ApiConsumes('multipart/form-data', 'application/json')
  create(@CurrentUser() user: Identity, @Body() body: unknown, @UploadedFile() poster?: UploadedImage) {
    requireSuperadmin(user);
    this.rate.check(user.id, 'write');
    const payload = read(customCompetitionInput, parseDetailsField(body));
    return this.customCompetitions.adminCreate(user, payload, poster);
  }

  @Get(':id/poster')
  @Header('Cache-Control', 'private, max-age=60')
  @ApiProduces('image/webp')
  async poster(@CurrentUser() user: Identity, @Param('id') competitionId: string) {
    requireSuperadmin(user);
    this.rate.check(user.id);
    return streamWebp(await this.customCompetitions.adminPoster(user, read(id, competitionId)));
  }

  @Patch(':id')
  @UseInterceptors(
    FileInterceptor('poster', {
      limits: {
        fileSize: customImageMaxUploadBytes,
        files: 1,
        fields: 1,
        parts: 3,
        fieldSize: 16_000,
      },
    }),
  )
  @ApiConsumes('multipart/form-data', 'application/json')
  update(
    @CurrentUser() user: Identity,
    @Param('id') competitionId: string,
    @Body() body: unknown,
    @UploadedFile() poster?: UploadedImage,
  ) {
    requireSuperadmin(user);
    this.rate.check(user.id, 'write');
    const payload = read(customCompetitionInput, parseDetailsField(body));
    return this.customCompetitions.adminUpdate(user, read(id, competitionId), payload, poster);
  }

  @Delete(':id')
  remove(@CurrentUser() user: Identity, @Param('id') competitionId: string) {
    requireSuperadmin(user);
    this.rate.check(user.id, 'write');
    return this.customCompetitions.adminDelete(user, read(id, competitionId));
  }
}
