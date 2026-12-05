import { Body, Controller, Get, Inject, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard, CurrentUser, PermissionGuard, Requires, type Identity } from './auth';
import { BodyContract, read } from './contracts';
import { confirmImport, discoverImport, previewImport } from './github-import-contracts';
import { GitHubQuestionImports } from './github-question-imports';
import { permissions as p } from './permissions';
import { id } from './workflow-contracts';

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('v1/admin/question-imports/github')
export class GitHubImportController {
  constructor(@Inject(GitHubQuestionImports) private readonly imports: GitHubQuestionImports) {}

  @Post('discover')
  @Requires(p.create)
  @BodyContract(discoverImport)
  discover(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.imports.discover(read(discoverImport, body).repository, user.id);
  }

  @Post('preview')
  @Requires(p.create)
  @BodyContract(previewImport)
  preview(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.imports.preview(read(previewImport, body), user.id);
  }

  @Post('confirm')
  @Requires(p.create)
  @BodyContract(confirmImport)
  confirm(@CurrentUser() user: Identity, @Body() body: unknown) {
    const { previewId, approveCatalog, selectedQuestions } = read(confirmImport, body);
    return this.imports.confirm(previewId, approveCatalog, user.id, selectedQuestions);
  }

  @Get()
  @Requires(p.create)
  history(@CurrentUser() user: Identity) {
    return this.imports.history(user.id);
  }

  @Get(':batchId')
  @Requires(p.create)
  detail(@CurrentUser() user: Identity, @Param('batchId') batchId: string) {
    return this.imports.detail(read(id, batchId), user.id);
  }
}
