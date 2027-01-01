import {
  Body, CanActivate, Controller, ExecutionContext, Get, Header, HttpException, Inject, Injectable, Param, Patch, Post, Query,
  StreamableFile, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { imageUploadLimits, type UploadedImage } from './assets';
import { AuthGuard, CurrentUser, type Identity, PermissionGuard, Requires } from './auth';
import { BodyContract, id, read } from './contracts';
import { Entitlements } from './entitlements';
import { Membership } from './membership';
import * as input from './payment-contracts';
import { maxEvidenceBytes } from './payment-evidence';
import { Payments } from './payments';
import { permissions as p } from './permissions';

@Injectable()
export class PaymentRateLimit implements CanActivate {
  private minute = 0;
  private readonly count = new Map<string, number>();

  canActivate(ctx: ExecutionContext) {
    const request = ctx.switchToHttp().getRequest<{ method: string; path: string; identity: Identity }>();
    const minute = Math.floor(Date.now() / 60_000);
    if (minute !== this.minute) {
      this.count.clear();
      this.minute = minute;
    }
    const write = request.method !== 'GET';
    const support = /^\/v1\/(?:admin\/)?support\//.test(request.path);
    const staff = Boolean(request.identity.permissions?.includes(p.read));
    const key = request.identity.id + ':' + write + (support ? ':support' : '');
    const previous = this.count.get(key) ?? 0;
    const limit = staff ? (write ? 120 : 300) : (write ? 12 : 90);
    if (previous >= limit || (!previous && this.count.size >= 4096)) {
      throw new HttpException(support ? 'Too many support requests. Try again shortly.' : 'Too many payment requests. Try again shortly.', 429);
    }
    this.count.set(key, previous + 1);
    return true;
  }
}

const Multipart = () => ApiBody({ schema: { type: 'object', required: ['screenshot', 'details'], properties: {
  screenshot: { type: 'string', format: 'binary' },
  details: { type: 'string', description: 'JSON with requestId and either confirmed, amountClaimedMmk and paymentDate, or amendment notes.' },
} } });
const Offset = () => ApiQuery({ name: 'offset', type: Number, required: false });
const evidenceFile = () => UseInterceptors(FileInterceptor('screenshot', {
  limits: { fileSize: maxEvidenceBytes, files: 1, fields: 1, parts: 3, fieldSize: 8_000 },
}));
const packageImageFile = () => UseInterceptors(FileInterceptor('image', { limits: { ...imageUploadLimits, fieldSize: 10_000 } }));
function productFields(body: unknown) {
  if (body && typeof body === 'object' && 'details' in body && typeof body.details === 'string') {
    try { return JSON.parse(body.details) as unknown; } catch { return null; }
  }
  return body;
}
function stream(bytes: Buffer) {
  return new StreamableFile(bytes, { type: 'image/webp', disposition: 'inline' });
}

@ApiTags('premium products')
@Controller('v1/products')
export class ProductsController {
  constructor(@Inject(Payments) private readonly payments: Payments) {}

  @Get()
  list() { return this.payments.products(); }

  @Get(':id')
  detail(@Param('id') productId: string) { return this.payments.product(read(id, productId)); }

  @Get(':id/image')
  @Header('Cache-Control', 'public, max-age=60')
  async image(@Param('id') productId: string) { return stream(await this.payments.packageImage(read(id, productId))); }
}

@ApiTags('payment portal')
@ApiBearerAuth()
@UseGuards(AuthGuard, PaymentRateLimit)
@Controller('v1/payments')
export class PaymentController {
  constructor(@Inject(Payments) private readonly payments: Payments) {}

  @Post('submissions')
  @BodyContract(input.draft)
  @ApiOperation({ summary: 'Create an idempotent payment draft with a server-side price snapshot' })
  start(@CurrentUser() user: Identity, @Body() body: unknown) { return this.payments.start(user.id, read(input.draft, body)); }

  @Get('my-submissions')
  @Offset()
  list(@CurrentUser() user: Identity, @Query() query: unknown) { return this.payments.mine(user.id, read(input.pages, query).offset); }

  @Post('references')
  @BodyContract(input.androidReference)
  @ApiOperation({ summary: 'Submit a KPay or Wave transaction reference for manual verification' })
  submitReference(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.payments.submitReference(user.id, read(input.androidReference, body));
  }

  @Get('references')
  @Offset()
  references(@CurrentUser() user: Identity, @Query() query: unknown) {
    return this.payments.references(user.id, read(input.pages, query).offset);
  }

  @Get('references/options')
  referenceOptions(@CurrentUser() user: Identity) { return this.payments.referenceOptions(user.id); }

  @Get('references/notices')
  notices(@CurrentUser() user: Identity) { return this.payments.notices(user.id); }

  @Post('references/notices/:id/seen')
  noticeSeen(@CurrentUser() user: Identity, @Param('id') notice: string) {
    return this.payments.noticeSeen(user.id, read(id, notice));
  }

  @Get('submissions/:id')
  detail(@CurrentUser() user: Identity, @Param('id') payment: string) { return this.payments.owned(user.id, read(id, payment)); }

  @Post('submissions/:id/evidence')
  @evidenceFile()
  @ApiConsumes('multipart/form-data')
  @Multipart()
  async upload(@CurrentUser() user: Identity, @Param('id') payment: string, @Body('details') details: unknown,
    @UploadedFile() file?: UploadedImage) {
    const json = read(z.string(), details);
    let fields: unknown;
    try { fields = JSON.parse(json); } catch { fields = null; }
    return this.payments.upload(user.id, read(id, payment), read(z.union([input.upload, input.amend]), fields), file);
  }

  @Get('submissions/:id/evidence/:evidenceId')
  async evidence(@CurrentUser() user: Identity, @Param('id') payment: string, @Param('evidenceId') evidenceId: string) {
    return stream(await this.payments.evidence(user.id, read(id, payment), read(id, evidenceId), false));
  }

  @Post('submissions/:id/cancel')
  @BodyContract(input.cancellation)
  cancel(@CurrentUser() user: Identity, @Param('id') payment: string, @Body() body: unknown) {
    return this.payments.cancel(user.id, read(id, payment), read(input.cancellation, body).requestId);
  }
}

@ApiTags('account access')
@ApiBearerAuth()
@UseGuards(AuthGuard, PaymentRateLimit)
@Controller('v1/entitlements/me')
export class EntitlementController {
  constructor(@Inject(Entitlements) private readonly entitlements: Entitlements,
    @Inject(Membership) private readonly membership: Membership) {}

  @Get()
  mine(@CurrentUser() user: Identity) { return this.entitlements.mine(user.id); }

  @Get('status')
  async status(@CurrentUser() user: Identity) {
    const [{ items: _items, ...status }, membership] = await Promise.all([
      this.entitlements.mine(user.id), this.membership.status(user.id),
    ]);
    return { ...status, ...(membership.enabled && { membership }) };
  }

  @Get('scopes')
  async scopes(@CurrentUser() user: Identity) {
    return (await this.entitlements.mine(user.id)).active.map(({ scope, scopeKey, scopeLabel, expiresAt }) => ({
      scope, scopeKey, scopeLabel, expiresAt,
    }));
  }
}

@ApiTags('admin payments')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard, PaymentRateLimit)
@Controller('v1/admin')
export class PaymentAdminController {
  constructor(@Inject(Payments) private readonly payments: Payments, @Inject(Entitlements) private readonly entitlements: Entitlements) {}

  @Get('payments')
  @Requires(p.paymentRead)
  @Offset()
  @ApiQuery({ name: 'status', enum: input.paymentStatuses, required: false })
  @ApiQuery({ name: 'source', enum: input.paymentSources, required: false })
  @ApiQuery({ name: 'q', type: String, required: false })
  @ApiQuery({ name: 'productId', type: String, required: false })
  @ApiQuery({ name: 'userId', type: String, required: false })
  @ApiQuery({ name: 'reviewerId', type: String, required: false })
  @ApiQuery({ name: 'reference', type: String, required: false })
  @ApiQuery({ name: 'amount', type: Number, required: false })
  @ApiQuery({ name: 'paymentFrom', type: String, required: false })
  @ApiQuery({ name: 'paymentTo', type: String, required: false })
  @ApiQuery({ name: 'submittedFrom', type: String, required: false })
  @ApiQuery({ name: 'submittedTo', type: String, required: false })
  queue(@CurrentUser() user: Identity, @Query() query: unknown) { return this.payments.queue(user.id, read(input.queue, query)); }

  @Get('payment-sales')
  @Requires(p.paymentRead, p.manageAdmin)
  sales(@Query() query: unknown) { return this.payments.sales(read(input.salesQuery, query)); }

  @Get('payments/:id')
  @Requires(p.paymentRead)
  async detail(@CurrentUser() user: Identity, @Param('id') payment: string) {
    const row = await this.payments.detail(user.id, read(id, payment));
    return { ...row, activeEntitlements: await this.entitlements.forSubmission(row.userId) };
  }

  @Get('payments/:id/review-history')
  @Requires(p.paymentRead, p.paymentAudit)
  @Offset()
  history(@CurrentUser() user: Identity, @Param('id') payment: string, @Query() query: unknown) {
    return this.payments.history(user.id, read(id, payment), read(input.pages, query).offset);
  }

  @Get('payment-audit')
  @Requires(p.manageAdmin, p.paymentAudit)
  @Offset()
  audit(@Query() query: unknown) { return this.payments.audit(read(input.pages, query).offset); }

  @Get('payments/:id/evidence/:evidenceId')
  @Requires(p.paymentRead, p.paymentReview)
  async evidence(@CurrentUser() user: Identity, @Param('id') payment: string, @Param('evidenceId') evidenceId: string) {
    return stream(await this.payments.evidence(user.id, read(id, payment), read(id, evidenceId), true));
  }

  @Post('payment-evidence/purge')
  @Requires(p.manageAdmin, p.paymentAudit)
  @BodyContract(z.strictObject({ evidenceId: id.optional(), confirmed: z.literal(true) }))
  purge(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.payments.purge(user.id, read(z.strictObject({ evidenceId: id.optional(), confirmed: z.literal(true) }), body).evidenceId);
  }

  @Patch('payments/:id/assign')
  @Requires(p.paymentRead, p.paymentAssign)
  @BodyContract(input.assignment)
  assign(@CurrentUser() user: Identity, @Param('id') payment: string, @Body() body: unknown) {
    return this.payments.action(user.id, read(id, payment), 'assign', read(input.assignment, body));
  }

  @Post('payments/:id/request-info')
  @Requires(p.paymentRead, p.paymentReview)
  @BodyContract(input.decision)
  request(@CurrentUser() user: Identity, @Param('id') payment: string, @Body() body: unknown) {
    return this.payments.action(user.id, read(id, payment), 'request-info', read(input.decision, body));
  }

  @Post('payments/:id/hold')
  @Requires(p.paymentRead, p.paymentReview)
  @BodyContract(input.hold)
  hold(@CurrentUser() user: Identity, @Param('id') payment: string, @Body() body: unknown) {
    return this.payments.action(user.id, read(id, payment), 'hold', read(input.hold, body));
  }

  @Post('payments/:id/reject')
  @Requires(p.paymentRead, p.paymentReject)
  @BodyContract(input.decision)
  reject(@CurrentUser() user: Identity, @Param('id') payment: string, @Body() body: unknown) {
    return this.payments.action(user.id, read(id, payment), 'reject', read(input.decision, body));
  }

  @Post('payments/:id/approve')
  @Requires(p.paymentRead, p.paymentApprove)
  @BodyContract(input.approval)
  approve(@CurrentUser() user: Identity, @Param('id') payment: string, @Body() body: unknown) {
    return this.payments.action(user.id, read(id, payment), 'approve', read(input.approval, body));
  }

  @Get('products')
  @Requires(p.productManage)
  products() { return this.payments.products(false); }

  @Get('products/:id/image')
  @Requires(p.productManage)
  @Header('Cache-Control', 'private, no-store')
  async productImage(@Param('id') product: string) {
    return stream(await this.payments.packageImage(read(id, product), false));
  }

  @Post('products/reorder')
  @Requires(p.productManage)
  @BodyContract(input.productReorder)
  reorderProducts(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.payments.reorderProducts(user.id, read(input.productReorder, body).orderedIds);
  }

  @Post('products')
  @Requires(p.productManage)
  @BodyContract(input.product)
  @packageImageFile()
  createProduct(@CurrentUser() user: Identity, @Body() body: unknown, @UploadedFile() file?: UploadedImage) {
    return this.payments.saveProduct(user.id, read(input.product, productFields(body)), undefined, undefined, file);
  }

  @Patch('products/:id')
  @Requires(p.productManage)
  @BodyContract(input.productUpdate)
  @packageImageFile()
  updateProduct(@CurrentUser() user: Identity, @Param('id') product: string, @Body() body: unknown,
    @UploadedFile() file?: UploadedImage) {
    const { version, ...data } = read(input.productUpdate, productFields(body));
    return this.payments.saveProduct(user.id, data, read(id, product), version, file);
  }

  @Get('payment-recipients')
  @Requires(p.productManage)
  recipients() { return this.payments.recipients(); }

  @Post('payment-recipients')
  @Requires(p.productManage)
  @BodyContract(input.recipient)
  saveRecipient(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.payments.saveRecipient(user.id, read(input.recipient, body));
  }

  @Patch('payment-recipients/:id')
  @Requires(p.productManage)
  @BodyContract(input.recipientUpdate)
  updateRecipient(@CurrentUser() user: Identity, @Param('id') recipientId: string, @Body() body: unknown) {
    return this.payments.updateRecipient(user.id, read(id, recipientId), read(input.recipientUpdate, body));
  }

  @Get('entitlements')
  @Requires(p.entitlementRead, p.manageAdmin)
  @Offset()
  @ApiQuery({ name: 'userId', type: String, required: false })
  @ApiQuery({ name: 'q', type: String, required: false })
  grants(@Query() query: unknown) {
    const { userId, offset, q } = read(input.entitlementQuery, query);
    return this.entitlements.list(userId, offset, q);
  }

  @Get('users/:id/entitlements')
  @Requires(p.entitlementRead, p.manageAdmin)
  @Offset()
  userGrants(@Param('id') userId: string, @Query() query: unknown) {
    return this.entitlements.list(read(id, userId), read(input.pages, query).offset);
  }

  @Post('entitlements/:id/revoke')
  @Requires(p.entitlementRevoke)
  @BodyContract(input.entitlementChange)
  revoke(@CurrentUser() user: Identity, @Param('id') grant: string, @Body() body: unknown) {
    return this.entitlements.change(user.id, read(id, grant), 'revoke', read(input.entitlementChange, body));
  }

  @Post('entitlements/:id/extend')
  @Requires(p.entitlementExtend)
  @BodyContract(input.entitlementExtension)
  extend(@CurrentUser() user: Identity, @Param('id') grant: string, @Body() body: unknown) {
    return this.entitlements.change(user.id, read(id, grant), 'extend', read(input.entitlementExtension, body));
  }
}
