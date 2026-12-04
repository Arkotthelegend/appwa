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
const paymentPermissions = new Set<PermissionCode>([
  p.paymentRead, p.paymentReview, p.paymentApprove, p.paymentReject, p.paymentAssign, p.paymentAudit,
  p.productManage, p.entitlementRead, p.entitlementRevoke, p.entitlementExtend,
]);

export const rolePermissions = {
  SUPER_ADMIN: Object.values(p),
  ADMIN: Object.values(p).filter((code) => !paymentPermissions.has(code)),
} satisfies Record<string, PermissionCode[]>;

export const assignableRoles = ['SUPER_ADMIN', 'ADMIN'] as const;
export type RoleCode = typeof assignableRoles[number];
