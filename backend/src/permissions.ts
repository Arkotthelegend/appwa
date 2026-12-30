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
  selfApprove: 'question.self_approve',
  publishOwn: 'question.publish_own',
  archive: 'question.archive',
  noteRead: 'note.read',
  noteManage: 'note.manage',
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

export const canSelfApprove = (codes: string[], superadmin: boolean) =>
  superadmin || codes.includes(p.selfApprove) || codes.includes(p.publishOwn);

export const canApproveQuestion = (codes: string[], creatorId: string | null, actorId: string) =>
  codes.includes(p.review) || (creatorId === actorId && codes.includes(p.publishOwn));

export const canPublishQuestion = (codes: string[], creatorId: string | null, actorId: string) =>
  codes.includes(p.publish) || (creatorId === actorId && codes.includes(p.publishOwn));

export const rolePermissions = {
  SUPER_ADMIN: Object.values(p),
  QUESTION_EDITOR: [
    p.read,
    p.questionRead,
    p.editOwn,
    p.editAny,
    p.explanation,
    p.assignExplanation,
    p.review,
    p.publish,
    p.selfApprove,
    p.archive,
    p.readReport,
    p.assignReport,
    p.resolveReport,
  ],
  QUESTION_AUTHOR: [
    p.read,
    p.questionRead,
    p.create,
    p.editOwn,
    p.publishOwn,
  ],
  NOTES_ADMIN: [
    p.read,
    p.noteRead,
    p.noteManage,
  ],
} satisfies Record<string, PermissionCode[]>;

export const assignableRoles = ['SUPER_ADMIN', 'QUESTION_EDITOR', 'QUESTION_AUTHOR', 'NOTES_ADMIN'] as const;
export type RoleCode = typeof assignableRoles[number];
