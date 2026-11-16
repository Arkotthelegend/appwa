export const permissions = {
  read: 'admin:read',
  catalog: 'catalog:write',
  draft: 'question:draft',
  legacyReview: 'question:review',
  legacyPublish: 'question:publish',
  questionRead: 'question.read',
  create: 'question.create',
  editOwn: 'question.edit_own',
  editAny: 'question.edit_any',
  explanation: 'question.explanation.edit',
  assignExplanation: 'question.explanation.assign',
  review: 'question.review',
  publish: 'question.publish',
  archive: 'question.archive',
  readReport: 'report.read',
  assignReport: 'report.assign',
  resolveReport: 'report.resolve',
  manageAdmin: 'admin.manage',
  audit: 'audit.read',
  competition: 'competition.manage',
  paymentRead: 'payment.read',
  paymentReview: 'payment.review',
  paymentApprove: 'payment.approve',
  paymentReject: 'payment.reject',
  paymentAssign: 'payment.assign',
  paymentAudit: 'payment.audit.read',
  productManage: 'product.manage',
  entitlementRead: 'entitlement.read',
  entitlementRevoke: 'entitlement.revoke',
  entitlementExtend: 'entitlement.extend',
  support: 'support.manage',
} as const;

export type PermissionCode = typeof permissions[keyof typeof permissions];
const p = permissions;
export const rankedBankAccess = (codes: string[]) => codes.includes(p.competition) || codes.includes(p.review);
const writer = [p.read, p.questionRead, p.draft, p.create, p.editOwn];
const reviewer = [p.read, p.questionRead, p.review, p.publish, p.legacyReview, p.legacyPublish, p.readReport, p.resolveReport];
const manager = [...writer, ...reviewer, p.catalog, p.editAny, p.archive, p.assignExplanation, p.assignReport];

export const rolePermissions = {
  SUPER_ADMIN: Object.values(p),
  CONTENT_MANAGER: [...new Set(manager)],
  QUESTION_WRITER: writer,
  COMPETITION_MANAGER: [...writer, p.competition],
  EXPLANATION_WRITER: [p.read, p.explanation],
  REVIEWER: reviewer,
  PAYMENT_REVIEWER: [p.read, p.paymentRead, p.paymentReview, p.paymentApprove, p.paymentReject, p.paymentAssign, p.paymentAudit, p.entitlementRead],
  SUPPORT_AGENT: [p.read, p.support],
  // Existing assignments retain their Phase 1 content capabilities.
  ADMIN: [...new Set(manager)],
  EDITOR: [...writer, p.editAny],
} satisfies Record<string, PermissionCode[]>;

export const assignableRoles = ['SUPER_ADMIN', 'CONTENT_MANAGER', 'QUESTION_WRITER', 'EXPLANATION_WRITER', 'REVIEWER', 'COMPETITION_MANAGER',
  'PAYMENT_REVIEWER', 'SUPPORT_AGENT'] as const;
export type RoleCode = keyof typeof rolePermissions;
