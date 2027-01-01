import { initializeApp } from '@firebase/app';
import { browserLocalPersistence, browserPopupRedirectResolver, indexedDBLocalPersistence, initializeAuth } from '@firebase/auth';

function origin(value: string | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.origin === value.replace(/\/$/, '') && (url.protocol === 'https:' ||
      (import.meta.env.DEV && url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))) {
      return url.origin;
    }
  } catch { /* Show the setup screen below. */ }
  return undefined;
}

const apiUrl = origin(import.meta.env.VITE_API_URL);
const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined;
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  projectId,
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined) || (projectId ? `${projectId}.firebaseapp.com` : undefined),
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};
export const auth = apiUrl && firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
  ? initializeAuth(initializeApp(firebaseConfig), {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    })
  : null;

export type Status = 'DRAFT' | 'IN_REVIEW' | 'CHANGES_REQUESTED' | 'APPROVED' | 'PUBLISHED' | 'ARCHIVED';
export type QuestionType = 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type SchoolGrade = 'G10' | 'G11' | 'G12';
export type SubjectCombination = 'BIO' | 'ECO';
export type CurriculumSubject = 'MYANMAR' | 'ENGLISH' | 'MATHEMATICS' | 'PHYSICS' | 'CHEMISTRY' | 'BIOLOGY' | 'ECONOMICS';
export type CurriculumApplicability = 'COMMON' | 'BIO' | 'ECO';
export type ImageAsset = { id: string; alt: string };
export type TopicTypeCounts = {
  SINGLE_CHOICE: number;
  FILL_BLANK: number;
  TRUE_FALSE: number;
  MULTIPLE_CHOICE: number;
};
export type TopicSubsectionsByType = {
  SINGLE_CHOICE: string[];
  FILL_BLANK: string[];
  TRUE_FALSE: string[];
  MULTIPLE_CHOICE: string[];
};
export type Subject = {
  sortOrder?: number;
  id: string;
  name: string;
  schoolGrade?: SchoolGrade | null;
  curriculumSubject?: CurriculumSubject | null;
  applicability?: CurriculumApplicability | null;
  publishedPublicCount?: number;
  publishedRankedCount?: number;
  topics: {
    id: string;
    name: string;
    chapterNumber?: number | null;
    questionCount?: number;
    typeCounts?: TopicTypeCounts;
    subsections?: string[];
    subsectionsByType?: TopicSubsectionsByType;
  }[];
};
export type DailyExamSlot = 'MYANMAR' | 'ENGLISH' | 'MATHEMATICS' | 'PHYSICS' | 'CHEMISTRY' | 'ELECTIVE';
export type DailyExamConfig = {
  id: string;
  version: number;
  enabled: boolean;
  timezone: string;
  startTime: string;
  startMinuteOfDay: number;
  entryWindowSeconds: number;
  entryCutoffTime: string;
  durationSeconds: number;
  questionCount: number;
  questionType: QuestionType;
  correctPoints: number;
  incorrectPoints: number;
  unansweredPoints: number;
  maximumAttemptsPerDay: number;
  updatedAt: string;
  effectiveDate: string;
  effectiveWindow: { startsAt: string; entryClosesAt: string; endsAt: string };
  allocationMode?: 'AUTO' | 'CUSTOM';
  customAllocation?: Record<DailyExamSlot, number> | null;
  allocation: Record<DailyExamSlot, number>;
  requiredPerSubject: Record<CurriculumSubject, number>;
  serverNow: string;
};
export type DailyExamReadiness = {
  eventDate: string;
  questionCount: number;
  allocation: Record<DailyExamSlot, number>;
  grades: {
    schoolGrade: SchoolGrade;
    ready: boolean;
    subjects: { curriculumSubject: CurriculumSubject; available: number; required: number; missing: number }[];
    warnings: string[];
  }[];
};
export type DailyExamPreview = {
  effectiveDate: string;
  startsAt: string;
  entryClosesAt: string;
  endsAt: string;
  allocationMode?: 'AUTO' | 'CUSTOM';
  customAllocation?: Record<DailyExamSlot, number> | null;
  allocation: Record<DailyExamSlot, number>;
  requiredPerSubject: Record<CurriculumSubject, number>;
  readiness: DailyExamReadiness;
};
export type DailyExamOccurrence = {
  id: string;
  eventDate: string;
  schoolGrade: SchoolGrade;
  status: string;
  effectiveStatus: string;
  configVersion: number;
  startsAt: string;
  entryClosesAt: string;
  endsAt: string;
  durationSeconds: number;
  questionCount: number;
  unavailableReason: string | null;
  cancelReason: string | null;
  entryCount: number;
  papers: { id: string; subjectCombination: SubjectCombination; checksum: string; generatedAt: string }[];
};
export type DailyExamEntry = {
  id: string;
  userId: string;
  displayName: string;
  schoolGrade: SchoolGrade;
  subjectCombination: SubjectCombination;
  status: string;
  score: number | null;
  correctCount: number | null;
  incorrectCount: number | null;
  unansweredCount: number | null;
  answeredCount: number | null;
  durationMs: number | null;
  startedAt: string;
  verifiedAt: string | null;
  invalidatedReason: string | null;
};
export type DailyExamRun = {
  id: string;
  trigger: string;
  startedAt: string;
  finishedAt: string | null;
  status: string;
  eventDate: string;
  summary: Record<string, unknown>;
  error: string | null;
};
export type QuestionRow = {
  questionId: string; topicId: string; prompt: string; status: Status; number: number; version: number;
  type: QuestionType; difficulty: Difficulty; tags: string[]; creatorId: string | null;
  submissionBlocker?: 'needs_explanation' | 'assigned' | null;
  reviewAction?: 'approve' | 'publish' | null;
};
export type QuestionList = { items: QuestionRow[]; next: string | null };
export type FormData = {
  topicId: string; prompt: string; explanation: string; options: { text: string; isCorrect: boolean }[];
  type: QuestionType; difficulty: Difficulty; tags: string[]; references: string[];
  imageId: string | null; explanationImageId: string | null; changeSummary?: string;
};
export type ReviewDecision = { id: string; action: string; actorId: string; note: string; createdAt: string };
export type Revision = Omit<FormData, 'topicId'> & {
  id: string; questionId: string; topicId: string; number: number; version: number; status: Status;
  question: { topicId: string; creatorId: string | null; publishedRevisionId: string | null; assignments: { id: string }[];
    rankedOnly?: boolean; isPremium?: boolean; premiumPackCode?: string | null };
  image: ImageAsset | null; explanationImage: ImageAsset | null; decisions?: ReviewDecision[];
  authorId: string | null; editorId: string | null; explanationAuthorId: string | null;
  reviewerId: string | null; publisherId: string | null; updatedAt: string;
};
export type Dashboard = {
  subjects: number; questions: number; published: number; drafts: number; awaitingReview: number; openReports: number | null;
  approved?: number;
  pendingPayments?: number | null;
  openTickets?: number | null;
  unavailableDailyExams?: number | null;
  recent: { questionId: string; prompt: string; status: Status; updatedAt: string }[];
  assigned: { explanations: number; reports: number };
  accountActivity?: { totalUsers: number; totalAdmins: number; dailyOnlineUsers: number; day: string };
};

export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly code?: string) { super(message); }
}

async function request(path: string, options: { method?: string; body?: unknown; signal?: AbortSignal; cache?: RequestCache } = {}) {
  const token = await auth?.currentUser?.getIdToken();
  if (!token) throw new ApiError(401, 'အကောင့် ပြန်ဝင်ပါ။');
  const data = options.body;
  const multipart = data instanceof globalThis.FormData;
  const deadline = AbortSignal.timeout(85_000);
  const signal = options.signal ? AbortSignal.any([options.signal, deadline]) : deadline;
  const response = await fetch(apiUrl + '/v1' + path, {
    method: options.method ?? 'GET', signal, cache: options.cache ?? 'no-store',
    headers: { Authorization: 'Bearer ' + token, ...(data === undefined || multipart ? {} : { 'Content-Type': 'application/json' }) },
    ...(data === undefined ? {} : { body: multipart ? data : JSON.stringify(data) }),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const detail = error?.details?.[0]?.message;
    throw new ApiError(response.status, ({
      401: 'အကောင့် ပြန်ဝင်ပါ။', 403: 'ဤလုပ်ဆောင်ချက်အတွက် ခွင့်ပြုချက် မရှိပါ။',
      409: 'မှတ်တမ်း ထပ်နေသည် သို့မဟုတ် ပြောင်းလဲသွားသည်။ စာရင်းကို ပြန်ဖွင့်ပါ။',
      502: 'ဆာဗာ စတင်နေပါသည်။ ခဏစောင့်ပြီး ပြန်ကြိုးစားပါ။',
      503: 'ဝန်ဆောင်မှု ခေတ္တ မရနိုင်ပါ။ ခဏစောင့်ပြီး ပြန်ကြိုးစားပါ။',
      504: 'ဆာဗာ တုံ့ပြန်မှု ကြာနေပါသည်။ ထပ်မံ ကြိုးစားပါ။',
    } as Record<number, string>)[response.status] ?? detail ?? error?.message ?? 'ပြန်ကြိုးစားပါ။', error?.code);
  }
  return response;
}

export async function api<T>(path: string, options?: Parameters<typeof request>[1]): Promise<T> {
  return (await request(path, options)).json() as Promise<T>;
}

export type CustomCompetitionDateMode = 'SINGLE_DAY' | 'DATE_RANGE';
export type CustomCompetitionStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type CustomCompetitionPhase = 'UPCOMING' | 'ACTIVE' | 'ENDED';
export type CustomCompetitionRow = {
  id: string;
  title: string;
  description: string;
  dateMode: CustomCompetitionDateMode;
  startDate: string;
  endDate: string;
  startsAt: string;
  endsAt: string;
  status: CustomCompetitionStatus;
  phase: CustomCompetitionPhase;
  version: number;
  hasPoster: boolean;
  posterSizeBytes: number | null;
  submissionCount: number;
  pendingReviewCount: number;
  createdAt: string;
  updatedAt: string;
};
export type CustomCompetitionSubmissionImageMeta = {
  id: string;
  position: number;
  width: number | null;
  height: number | null;
  sizeBytes: number;
};
export type CustomCompetitionRewardTier = 'FIRST' | 'SECOND' | 'THIRD' | 'SPECIAL';
export type CustomCompetitionRewardInfo = {
  id: string;
  tier: CustomCompetitionRewardTier;
  achievementLabel: string;
  message: string | null;
  awardedAt: string;
  popupSeenAt: string | null;
  awardedBy: (PersonSummary & { id: string }) | null;
};
export type CustomCompetitionSubmissionRow = {
  id: string;
  competitionId: string;
  competition: {
    id: string;
    title: string;
    dateMode: CustomCompetitionDateMode;
    startDate: string;
    endDate: string;
  };
  user: PersonSummary & { id: string };
  participantName: string;
  currentGrade: string;
  phoneNumber: string;
  answerText: string | null;
  status: 'SUBMITTED' | 'REVIEWED';
  adminNote: string | null;
  reviewedAt: string | null;
  reviewedBy: (PersonSummary & { id: string }) | null;
  submittedAt: string;
  images: CustomCompetitionSubmissionImageMeta[];
  reward: CustomCompetitionRewardInfo | null;
};
export type CustomCompetitionSubmissionsResponse = {
  items: CustomCompetitionSubmissionRow[];
  total: number;
  next: number | null;
  counts: {
    total: number;
    submitted: number;
    reviewed: number;
    rewarded: number;
  };
};

export async function imageBlob(id: string, signal: AbortSignal) {
  return (await request('/admin/assets/' + id, { signal, cache: 'default' })).blob();
}

export async function customCompetitionPoster(id: string, signal?: AbortSignal) {
  return (await request('/admin/custom-competitions/' + encodeURIComponent(id) + '/poster', { signal })).blob();
}

export async function customSubmissionImage(submissionId: string, imageId: string, signal?: AbortSignal) {
  return (
    await request(
      '/admin/custom-competitions/submissions/' + encodeURIComponent(submissionId) + '/images/' + encodeURIComponent(imageId),
      { signal },
    )
  ).blob();
}

export async function premiumPackageImage(id: string, signal?: AbortSignal) {
  return (await request('/admin/products/' + id + '/image', { signal })).blob();
}

export async function paymentEvidence(id: string, evidenceId: string) {
  return (await request('/admin/payments/' + id + '/evidence/' + evidenceId)).blob();
}

export function query(path: string, parameters: Record<string, string | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(parameters)) if (value) search.set(key, value);
  return path + (search.size ? '?' + search.toString() : '');
}

export function message(error: unknown) {
  return error instanceof ApiError ? error.message : 'ဆာဗာကို ချိတ်ဆက်၍ မရပါ။ ပြန်ကြိုးစားပါ။';
}

export const statusText: Record<Status, string> = {
  DRAFT: 'မူကြမ်း', IN_REVIEW: 'စစ်ဆေးဆဲ', CHANGES_REQUESTED: 'ပြင်ဆင်ရန်', APPROVED: 'အတည်ပြုပြီး',
  PUBLISHED: 'ထုတ်ဝေပြီး', ARCHIVED: 'မှတ်တမ်းသိမ်းပြီး',
};
export const typeText: Record<QuestionType, string> = {
  SINGLE_CHOICE: 'အဖြေတစ်ခုရွေး', MULTIPLE_CHOICE: 'အဖြေများရွေး', TRUE_FALSE: 'မှန် / မှား',
};
export const difficultyText: Record<Difficulty, string> = { EASY: 'လွယ်', MEDIUM: 'အလယ်အလတ်', HARD: 'ခက်' };

export type PersonSummary = { displayName?: string | null; email?: string | null };
export function accountUsername(person: PersonSummary | null | undefined): string | null {
  const email = person?.email?.trim();
  if (!email) return null;
  const at = email.indexOf('@');
  if (at <= 0) return null;
  const local = email.slice(0, at).trim();
  return local || null;
}

export function personDisplay(person: PersonSummary | null | undefined, fallbackId?: string | null) {
  const name = person?.displayName?.trim() || null;
  const email = person?.email?.trim() || null;
  const username = accountUsername(person);
  const fromEmail = !name && !!username;
  const primary = name ?? username ?? (fallbackId ? fallbackId.slice(0, 8) : '');
  const parts = primary.split(/[\s._-]+/).filter(Boolean);
  const initials = parts.length >= 2
    ? (Array.from(parts[0]!)[0] ?? '') + (Array.from(parts[1]!)[0] ?? '')
    : Array.from(primary.trim()).slice(0, 2).join('');
  return {
    primary,
    username,
    email,
    fromEmail,
    initials: (initials || '?').toUpperCase(),
  };
}

export function personLabel(person: PersonSummary | null | undefined, fallbackId?: string | null) {
  const name = person?.displayName?.trim();
  const mail = person?.email?.trim();
  if (name && mail) return `${name} (${mail})`;
  if (name) return name;
  if (mail) return mail;
  return fallbackId ? fallbackId.slice(0, 8) : '';
}
export type Page<T> = { items: T[]; next: string | null };
export type NumberedPage<T> = Page<T> & { total: number; page: number; pageSize: number; totalPages: number };
export type UserRow = { id: string; createdAt: string; roles: { roleCode: string }[]; displayName?: string | null; email?: string | null };
export type DirectoryUser = UserRow & {
  displayName: string | null;
  email: string | null;
  lastActiveDay?: string | null;
  schoolGrade?: SchoolGrade | null;
  subjectCombination?: SubjectCombination | null;
};
export type ExplanationTask = {
  id: string; questionId: string; sourceRevisionId: string; workingRevision: Revision; assigneeId: string;
  assignedById: string; note: string; status: string; version: number; updatedAt: string;
  decisions?: ReviewDecision[];
};
export type ReportRow = {
  id: string; revisionId: string; reasonCode: string; reason: string; status: string; priority: string;
  user?: PersonSummary | null;
  assigneeId: string | null; assignee?: PersonSummary | null; resolution: string | null; createdAt: string; version: number;
  revision: { questionId: string; number: number; prompt: string; topic: { name: string; subject: { id: string; name: string } } };
  events?: { id: string; actorId: string; actor?: PersonSummary | null; action: string; createdAt: string; detail: Record<string, unknown> }[];
};
export const reportReason: Record<string, string> = {
  WRONG_ANSWER: 'အဖြေမှား', UNCLEAR_QUESTION: 'မေးခွန်း မရှင်းလင်း', WRONG_EXPLANATION: 'ရှင်းလင်းချက် မမှန်ပါ',
  TYPO: 'စာလုံးပေါင်းမှား', DUPLICATE: 'မေးခွန်း ထပ်နေသည်', OTHER: 'အခြား',
};
export const reportStatus: Record<string, string> = {
  OPEN: 'စစ်ဆေးရန်', RESOLVED: 'ဖြေရှင်းပြီး', REJECTED: 'ပယ်ချပြီး', DUPLICATE: 'ထပ်နေ', DISMISSED: 'ပယ်ချပြီး',
};
export const priorityText: Record<string, string> = { LOW: 'နိမ့်', NORMAL: 'ပုံမှန်', HIGH: 'မြင့်' };
