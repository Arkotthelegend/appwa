import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard, CurrentUser, type Identity, PermissionGuard, Requires } from './auth';
import { BodyContract, id, read } from './contracts';
import * as grammarContracts from './grammar-contracts';
import { Entitlements } from './entitlements';
import { GrammarNotes } from './grammar-notes';
import { permissions as p } from './permissions';

@ApiTags('grammar notes')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('v1/grammar-notes')
export class GrammarNotesController {
  constructor(@Inject(GrammarNotes) private readonly grammar: GrammarNotes,
    @Inject(Entitlements) private readonly entitlements: Entitlements) {}

  @Get()
  @ApiOperation({ summary: 'Return published offline-syncable Grammar notes and self-check items' })
  async list(@CurrentUser() user: Identity) {
    const grants = await this.entitlements.mine(user.id);
    return this.grammar.publishedCatalog(grants.active.some(grant => grant.scope === 'ALL'));
  }
}

@ApiTags('admin grammar notes')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('v1/admin/grammar-notes')
export class GrammarNotesAdminController {
  constructor(@Inject(GrammarNotes) private readonly grammar: GrammarNotes) {}

  @Get('topics')
  @Requires(p.noteRead)
  @ApiOperation({ summary: 'List grammar topics for Admin CMS' })
  listTopics(@Query() query: unknown) {
    return this.grammar.adminListTopics(read(grammarContracts.grammarAdminListQuery, query));
  }

  @Get('topics/:id')
  @Requires(p.noteRead)
  @ApiOperation({ summary: 'Get grammar topic details, note blocks, and sentences' })
  getTopic(@Param('id') topicId: string) {
    return this.grammar.adminGetTopic(read(id, topicId));
  }

  @Post('topics')
  @Requires(p.noteManage)
  @BodyContract(grammarContracts.createGrammarTopicInput)
  @ApiOperation({ summary: 'Create a new grammar topic' })
  createTopic(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.grammar.createTopic(user.id, read(grammarContracts.createGrammarTopicInput, body));
  }

  @Patch('topics/:id')
  @Requires(p.noteManage)
  @BodyContract(grammarContracts.updateGrammarTopicInput)
  @ApiOperation({ summary: 'Update a grammar topic or its note blocks' })
  updateTopic(@CurrentUser() user: Identity, @Param('id') topicId: string, @Body() body: unknown) {
    return this.grammar.updateTopic(user.id, read(id, topicId), read(grammarContracts.updateGrammarTopicInput, body));
  }

  @Delete('topics/:id')
  @Requires(p.noteManage)
  @ApiOperation({ summary: 'Delete a grammar topic and its sentences' })
  deleteTopic(@CurrentUser() user: Identity, @Param('id') topicId: string) {
    return this.grammar.deleteTopic(user.id, read(id, topicId));
  }

  @Post('topics/:id/items')
  @Requires(p.noteManage)
  @BodyContract(grammarContracts.createGrammarItemInput)
  @ApiOperation({ summary: 'Add a self-check grammar sentence to a topic' })
  addItem(@CurrentUser() user: Identity, @Param('id') topicId: string, @Body() body: unknown) {
    return this.grammar.addItem(user.id, read(id, topicId), read(grammarContracts.createGrammarItemInput, body));
  }

  @Post('topics/:id/items/bulk')
  @Requires(p.noteManage)
  @BodyContract(grammarContracts.bulkImportGrammarItemsInput)
  @ApiOperation({ summary: 'Bulk import grammar sentences from JSON' })
  bulkImport(@CurrentUser() user: Identity, @Param('id') topicId: string, @Body() body: unknown) {
    return this.grammar.bulkImportItems(user.id, read(id, topicId), read(grammarContracts.bulkImportGrammarItemsInput, body));
  }

  @Patch('topics/:id/items/:itemId')
  @Requires(p.noteManage)
  @BodyContract(grammarContracts.updateGrammarItemInput)
  @ApiOperation({ summary: 'Update a self-check grammar sentence' })
  updateItem(
    @CurrentUser() user: Identity,
    @Param('id') topicId: string,
    @Param('itemId') itemId: string,
    @Body() body: unknown,
  ) {
    return this.grammar.updateItem(
      user.id,
      read(id, topicId),
      read(id, itemId),
      read(grammarContracts.updateGrammarItemInput, body),
    );
  }

  @Delete('topics/:id/items/:itemId')
  @Requires(p.noteManage)
  @ApiOperation({ summary: 'Delete a self-check grammar sentence' })
  deleteItem(@CurrentUser() user: Identity, @Param('id') topicId: string, @Param('itemId') itemId: string) {
    return this.grammar.deleteItem(user.id, read(id, topicId), read(id, itemId));
  }
}
