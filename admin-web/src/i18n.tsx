import React, { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Difficulty, QuestionType, Status } from './api';
import type { EffectiveQuestionType } from './questionFormat';
import { localizeAdminCopy, type CopyParameters } from './adminCopy';

export type Language = 'my' | 'en';

export interface Translations {
  // Brand & Shell
  brandName: string;
  browserTitle: string;
  languageSelection: string;
  useLightTheme: string;
  useDarkTheme: string;
  adminBadge: string;
  mainNav: string;
  signOut: string;
  skipContent: string;
  loading: string;
  loadingSession: string;
  loadingConnection: string;
  loadingDashboard: string;
  loadingSessionWait: string;
  loadingServerWait: string;
  loadingTipTitle: string;
  loadingTipQueues: string;
  loadingTipPublish: string;
  loadingTipLinks: string;
  loadingPauseTips: string;
  loadingResumeTips: string;
  noPermissionTitle: string;
  noPermissionDesc: string;
  retry: string;
  savedNotice: string;

  // Sections
  navDashboard: string;
  navQuestions: string;
  navGrammar: string;
  navCatalog: string;
  navExplanations: string;
  navReports: string;
  navCompetitions: string;
  navPayments: string;
  navSupport: string;
  navPeople: string;
  navAudit: string;
  navContent: string;
  navOperations: string;
  navAdministration: string;

  // Login
  loginTitle: string;
  emailLabel: string;
  emailPlaceholder: string;
  passwordLabel: string;
  passwordPlaceholder: string;
  signInBtn: string;
  signingInBtn: string;
  continueWithGoogle: string;
  orDivider: string;
  loginError: string;
  googleSignInError: string;
  googlePopupBlocked: string;
  googleDomainUnauthorized: string;
  adminOnlyLoginError: string;
  adminOnlyLoginHint: string;
  notConfigured: string;

  // Overview
  metricPublished: string;
  metricDrafts: string;
  contentTotals: string;
  metricReviewAction: string;
  readyToPublish: string;
  recentQuestions: string;
  noRecentQuestions: string;
  myTasks: string;
  taskExplanations: string;
  taskReports: string;
  totalOpenReports: string;
  accountActivity: string;
  totalAccounts: string;
  totalAdmins: string;
  onlineToday: string;
  onlineTodayDetail: string;
  viewAccounts: string;

  // Accounts
  accountFilter: string;
  allAccounts: string;
  adminsOnly: string;
  noAccounts: string;
  noAccountName: string;
  noAccountEmail: string;
  searchAccounts: string;
  searchAccountsButton: string;
  clearAccountSearch: string;
  manageAccountRole: string;
  confirmAccountRole: string;
  superadminRole: string;
  questionEditorRole: string;
  questionAuthorRole: string;
  notesAdminRole: string;
  adminRole: string;
  learnerRole: string;
  newRole: string;
  chooseRole: string;
  grantRole: string;
  revokeRole: string;
  confirmRevokeRole: string;
  specialistRolesLabel: string;
  specialistRolesHint: string;
  fullAccessRoleLabel: string;
  superadminExclusiveHint: string;
  questionEditorDesc: string;
  questionAuthorDesc: string;
  notesAdminDesc: string;
  superadminDesc: string;
  saveRoles: string;
  removeAllRoles: string;
  confirmSaveRolesTitle: string;
  confirmSaveRolesDesc: string;
  confirmRemoveAllRolesTitle: string;
  confirmRemoveAllRolesDesc: string;
  selectedRolesSummary: string;
  noStaffRolesSelected: string;
  noRecords: string;
  paginationLabel: string;
  showingRange: string;
  perPage: string;
  firstPage: string;
  prevPage: string;
  nextPage: string;
  lastPage: string;
  pageOf: string;
  jumpToPage: string;
  goToPage: string;
  searchAudit: string;
  clearAuditSearch: string;

  // Register & Filters
  questionRegisterTitle: string;
  newQuestionBtn: string;
  searchLabel: string;
  searchPlaceholder: string;
  statusLabel: string;
  typeLabel: string;
  difficultyLabel: string;
  subjectLabel: string;
  tagLabel: string;
  tagPlaceholder: string;
  allOption: string;
  filterBtn: string;
  clearFilterBtn: string;
  selectedCount: string;
  batchSubmitBtn: string;
  batchAllowBtn: string;
  batchApprovePublishBtn: string;
  batchApprovePublishConfirm: string;
  batchPublishBtn: string;
  batchWorking: string;
  batchAllowConfirm: string;
  batchPublishConfirm: string;
  batchAllowedNotice: string;
  batchPublishedNotice: string;
  refreshDashboard: string;
  refreshingDashboard: string;
  refreshQuestions: string;
  noQuestionsFound: string;
  loadMoreBtn: string;
  batchSubmittedNotice: string;
  questionQueues: string;
  selectQuestion: string;
  draftReadiness: string;
  readyDrafts: string;
  missingExplanation: string;
  assignedDrafts: string;
  selectEligible: string;
  clearSelection: string;
  moreQuestionFilters: string;
  filterTopic: string;
  browseSubjectLabel: string;
  browseGradeLabel: string;
  browseChapterLabel: string;
  browseTypeLabel: string;
  browseSubsectionLabel: string;
  browseOtherSubjects: string;
  clearPathBtn: string;
  rankedBankBadge: string;

  // Question Editor Studio
  editorEditTitle: string;
  editorNewTitle: string;
  versionLabel: string;
  closeBtn: string;
  previewBtn: string;
  historyBtn: string;
  relatedReportsBtn: string;
  previewHeading: string;
  emptyChoiceNotice: string;
  explanationPreviewLabel: string;
  assignedToWriterNotice: string;
  rankedCompetitionNotice: string;
  rankedOnlyCheckbox: string;
  subjectAndTopicLabel: string;
  selectTopicOption: string;
  questionTypeLabel: string;
  questionDifficultyLabel: string;
  questionPromptLabel: string;
  questionPromptPlaceholder: string;
  checkDuplicatesBtn: string;
  duplicateFoundNotice: string;
  noDuplicatesNotice: string;
  attachQuestionImage: string;
  attachExplanationImage: string;
  answerChoicesLegend: string;
  singleChoiceHelp: string;
  multipleChoiceHelp: string;
  addChoiceBtn: string;
  choicePlaceholder: string;
  removeChoiceBtn: string;
  explanationLabel: string;
  explanationHelp: string;
  explanationPlaceholder: string;
  tagsLabel: string;
  tagsHelp: string;
  tagsPlaceholder: string;
  referencesLabel: string;
  referencesHelp: string;
  referencesPlaceholder: string;
  changeSummaryLabel: string;
  changeSummaryPlaceholder: string;
  reviewerNoteLabel: string;
  reviewerNotePlaceholder: string;
  saveDraftBtn: string;
  submitReviewBtn: string;
  requestChangesBtn: string;
  approveBtn: string;
  approvePublishBtn: string;
  approvePublishConfirm: string;
  publishBtn: string;
  newRevisionBtn: string;
  archiveBtn: string;
  otherReviewerMustApprove: string;
  archiveConfirm: string;
  unsavedWarning: string;
  assignWriterTitle: string;
  assignWriterIdLabel: string;
  assignWriterIdPlaceholder: string;
  assignWriterNoteLabel: string;
  assignWriterNotePlaceholder: string;
  assignWriterBtn: string;
  saveAndSubmit: string;
  saveAndSubmitFailed: string;
  addExplanationBeforeReview: string;
  returnedFeedback: string;
  reviewFields: string;
  fillBlankAnswerLabel: string;
  fillBlankAnswerPlaceholder: string;
  fillBlankAnswerHelp: string;
  fillBlankPreviewLabel: string;
  initialLetterAnswerLabel: string;
  initialLetterAnswerPlaceholder: string;
  initialLetterAnswerHelp: string;
  initialLetterPreviewLabel: string;
  subsectionLabel: string;
  subsectionPlaceholder: string;
  subsectionHelp: string;
  optionalFieldsLabel: string;
  publishedEditBanner: string;
  archivedEditBanner: string;
  editPublishedBtn: string;

  // Catalog
  catalogTitle: string;
  newSubjectHeading: string;
  subjectNameLabel: string;
  newTopicLabel: string;
  topicNameLabel: string;
  editSubjectNameLabel: string;
  topicsCountBadge: string;
  includedTopics: string;
  noTopics: string;
  saveBtn: string;
  noSubjects: string;

  // Support
  supportTitle: string;
  supportFaqTitle: string;
  supportFaqHelp: string;
  supportFaqLoad: string;
  supportFaqCategory: string;
  supportFaqLanguage: string;
  supportFaqAnswer: string;
  supportFaqSave: string;
  supportFaqSaved: string;
  noTickets: string;
  accessLevel: string;
  responseLabel: string;
  replyBtn: string;
  replyInputLabel: string;
  replyPlaceholder: string;
  sendReplyBtn: string;
  cancelBtn: string;
  prevPageBtn: string;
  nextPageBtn: string;
}

const translations: Record<Language, Translations> = {
  my: {
    // Brand & Shell
    brandName: 'Reed',
    browserTitle: 'Reed | စီမံခန့်ခွဲရေး',
    languageSelection: 'ဘာသာစကား ရွေးချယ်ရန်',
    useLightTheme: 'အလင်းပုံစံ သုံးရန်',
    useDarkTheme: 'အမှောင်ပုံစံ သုံးရန်',
    adminBadge: 'စီမံသူ',
    mainNav: 'စီမံခန့်ခွဲရေး မီနူး',
    signOut: 'ထွက်ရန်',
    skipContent: 'ပင်မအကြောင်းအရာသို့ သွားရန်',
    loading: 'ဖွင့်နေသည်…',
    loadingSession: "အကောင့် အခြေအနေ စစ်ဆေးနေသည်…",
    loadingConnection: "Reed Admin သို့ ချိတ်ဆက်နေသည်…",
    loadingDashboard: "လုပ်ငန်း အနှစ်ချုပ် ဖွင့်နေသည်…",
    loadingSessionWait: "သင့်အကောင့် အခြေအနေ စစ်ဆေးနေဆဲ ဖြစ်သည်။",
    loadingServerWait: "ခေတ္တ အသုံးမပြုထားပါက ဆာဗာ ပြန်ဖွင့်ရန် အချိန် အနည်းငယ် ကြာနိုင်သည်။",
    loadingTipTitle: "စောင့်နေစဉ် သိထားရန်",
    loadingTipQueues: "လုပ်ငန်း အနှစ်ချုပ်မှ စစ်ဆေးရန် သို့မဟုတ် ထုတ်ဝေရန် စာရင်းကို တိုက်ရိုက် ဖွင့်နိုင်သည်။",
    loadingTipPublish: "မေးခွန်း ၂၀ ခုအထိ တစ်ကြိမ်တည်း အတည်ပြုနိုင်သည်။ အတည်ပြုပြီးမှ ထုတ်ဝေနိုင်သည်။",
    loadingTipLinks: "စစ်ထုတ်ထားသည့် စာရင်းကို ပြန်ဖွင့်ရန် သို့မဟုတ် လုပ်ဖော်ကိုင်ဖက်နှင့် မျှဝေရန် URL ကို ကူးယူထားပါ။",
    loadingPauseTips: "အကြံပြုချက်များ ခေတ္တရပ်ရန်",
    loadingResumeTips: "အကြံပြုချက်များ ဆက်ပြရန်",
    noPermissionTitle: 'ဤအကောင့်တွင် စီမံခန့်ခွဲခွင့် မရှိပါ',
    noPermissionDesc: 'စီမံသူကို ဆက်သွယ်ပြီး လိုအပ်တဲ့ ခွင့်ပြုချက် တောင်းပါ။',
    retry: 'ပြန်ဖွင့်ရန်',
    savedNotice: 'သိမ်းဆည်းပြီး',

    // Sections
    navDashboard: 'လုပ်ငန်း အနှစ်ချုပ်',
    navQuestions: 'မေးခွန်းများ',
    navGrammar: 'Grammar မှတ်စုများ',
    navCatalog: 'ဘာသာရပ်နှင့် ခေါင်းစဉ်များ',
    navExplanations: 'ရှင်းလင်းချက်များ',
    navReports: 'တိုင်ကြားချက်များ',
    navCompetitions: 'ပြိုင်ပွဲများ',
    navPayments: 'ငွေပေးချေမှု',
    navSupport: 'အကူအညီဌာန',
    navPeople: 'အကောင့်များ',
    navAudit: 'စီမံမှု မှတ်တမ်း',
    navContent: 'အကြောင်းအရာ',
    navOperations: 'လုပ်ငန်းများ',
    navAdministration: 'စီမံရေး',

    // Login
    loginTitle: 'Reed စီမံခန့်ခွဲရေး',
    emailLabel: 'အီးမေးလ်',
    emailPlaceholder: 'admin@example.com',
    passwordLabel: 'စကားဝှက်',
    passwordPlaceholder: '••••••••',
    signInBtn: 'အကောင့်ဝင်ရန်',
    signingInBtn: 'ဝင်ရောက်နေသည်…',
    continueWithGoogle: 'Google ဖြင့် ဆက်လုပ်ရန်',
    orDivider: 'သို့မဟုတ်',
    loginError: 'အကောင့် ဝင်၍မရပါ။ အီးမေးလ်နှင့် စကားဝှက်ကို စစ်ဆေးပါ။',
    googleSignInError: 'Google ဖြင့် ဝင်၍မရပါ။ ထပ်စမ်းကြည့်ပါ။',
    googlePopupBlocked: 'Browser မှ popup ကို ပိတ်ထားပါသည်။ Popup ခွင့်ပြုပြီး ထပ်စမ်းပါ။',
    googleDomainUnauthorized: 'ဤဝဘ်လိပ်စာကို Firebase Authentication တွင် ခွင့်ပြုထားခြင်း မရှိသေးပါ။',
    adminOnlyLoginError: 'Admin တာဝန် သတ်မှတ်ထားသော အကောင့်များသာ Reed စီမံခန့်ခွဲရေးသို့ ဝင်ရောက်နိုင်ပါသည်။',
    adminOnlyLoginHint: 'Admin တာဝန်ပေးထားသော အကောင့်များသာ ဝင်ရောက်နိုင်ပါသည်။',
    notConfigured: 'ချိတ်ဆက်မှု မသတ်မှတ်ရသေးပါ။ admin-web/.env.example ကို အသုံးပြုပြီး API နှင့် Firebase ကို သတ်မှတ်ပါ။',

    // Overview
    metricPublished: 'ထုတ်ဝေပြီး မေးခွန်းများ',
    metricDrafts: 'မူကြမ်း မေးခွန်းများ',
    contentTotals: 'မေးခွန်း အရေအတွက်',
    metricReviewAction: 'စစ်ဆေးရန် မေးခွန်းများ',
    readyToPublish: 'ထုတ်ဝေရန် အသင့်',
    recentQuestions: 'နောက်ဆုံး ပြင်ဆင်ထားသည့် မေးခွန်းများ',
    noRecentQuestions: 'ဖော်ပြရန် မေးခွန်း မရှိသေးပါ။',
    myTasks: 'လုပ်ဆောင်ရန်',
    taskExplanations: 'ရှင်းလင်းချက်များ',
    taskReports: 'တိုင်ကြားချက်များ',
    totalOpenReports: 'မပိတ်ရသေးသည့် တိုင်ကြားချက် စုစုပေါင်း',
    accountActivity: 'အကောင့် အသုံးပြုမှု',
    totalAccounts: 'အကောင့် စုစုပေါင်း',
    totalAdmins: 'စီမံသူ စုစုပေါင်း',
    onlineToday: 'ယနေ့ အွန်လိုင်း အသုံးပြုသူများ',
    onlineTodayDetail: '{date} (မြန်မာစံတော်ချိန်)',
    viewAccounts: 'အကောင့်များ ကြည့်ရန်',
    accountFilter: 'အကောင့် အမျိုးအစား',
    allAccounts: 'အကောင့်အားလုံး',
    adminsOnly: 'စီမံသူများသာ',
    noAccounts: 'ဤစာရင်းတွင် အကောင့် မရှိသေးပါ။',
    noAccountName: 'အမည် မရှိသေးပါ',
    noAccountEmail: 'အီးမေးလ် မရှိသေးပါ',
    searchAccounts: 'အမည်၊ အီးမေးလ် သို့မဟုတ် ID ဖြင့် ရှာရန်',
    searchAccountsButton: 'ရှာရန်',
    clearAccountSearch: 'ရှာဖွေမှု ရှင်းရန်',
    manageAccountRole: 'အကောင့်တာဝန်များ စီမံရန်',
    confirmAccountRole: 'ဤအကောင့်ကို {role} အဖြစ် သတ်မှတ်မလား။',
    superadminRole: 'အထက်အဆင့် စီမံသူ',
    questionEditorRole: 'မေးခွန်းပြုပြင်သူ',
    questionAuthorRole: 'မေးခွန်းထည့်သူ',
    notesAdminRole: 'မှတ်စုစီမံသူ',
    adminRole: 'စီမံသူ',
    learnerRole: 'လေ့လာသူ',
    newRole: 'တာဝန်အသစ်',
    chooseRole: 'ရွေးပါ',
    grantRole: 'ခွင့်ပြုရန်',
    revokeRole: '{role} တာဝန်ကို ရုပ်သိမ်းရန်',
    confirmRevokeRole: '{role} တာဝန်ကို ရုပ်သိမ်းမည်လား။',
    specialistRolesLabel: 'သီးသန့် စီမံသူ တာဝန်များ (၁ ခုမှ ၃ ခုထိ ပေါင်းခန့်နိုင်သည်)',
    specialistRolesHint: 'လိုချင်သော တာဝန်များကို အမှန်ခြစ်၍ အကောင့်တစ်ခုတည်းတွင် အတူတကွ ခန့်အပ်နိုင်ပါသည်။',
    fullAccessRoleLabel: 'စနစ်အပြည့်အစုံ စီမံခွင့်',
    superadminExclusiveHint: 'အထက်အဆင့် စီမံသူကို ရွေးလိုက်ပါက တခြား သီးသန့်တာဝန်များကို အလိုအလျောက် ဖယ်ရှားပြီး Superadmin တစ်ခုတည်းအဖြစ် သတ်မှတ်ပါမည်။',
    questionEditorDesc: 'ရှိပြီးသား မေးခွန်းများ ပြင်ဆင်/အတည်ပြု/ထုတ်ဝေ/သိမ်းဆည်းခြင်းနှင့် တိုင်ကြားချက်များ ဖြေရှင်းခြင်း',
    questionAuthorDesc: 'မေးခွန်းအသစ် ထည့်သွင်းခြင်း၊ GitHub Import နှင့် ကိုယ်ထည့်သော မေးခွန်းများ ထုတ်ဝေခြင်း',
    notesAdminDesc: 'ဘာသာရပ် မှတ်စုများနှင့် သဒ္ဒါ မှတ်စုများကို ရေးသား/ပြင်ဆင်/ထုတ်ပြန်ခြင်း',
    superadminDesc: 'ငွေပေးချေမှု၊ ပြိုင်ပွဲ၊ အကူအညီ၊ ဆက်တင်နှင့် အကောင့်တာဝန် စီမံခန့်ခွဲမှုအပါအဝင် အားလုံး',
    saveRoles: 'တာဝန်များ သိမ်းဆည်းရန်',
    removeAllRoles: 'တာဝန်အားလုံး ဖယ်ရှားရန်',
    confirmSaveRolesTitle: 'အကောင့်တာဝန်များကို အတည်ပြုမလား။',
    confirmSaveRolesDesc: 'ဤအကောင့်၏ စီမံခွင့်များကို အောက်ပါအတိုင်း ချက်ချင်း ပြောင်းလဲသတ်မှတ်ပါမည်။',
    confirmRemoveAllRolesTitle: 'စီမံသူ တာဝန်အားလုံးကို ဖယ်ရှားမလား။',
    confirmRemoveAllRolesDesc: 'ဤအကောင့်၏ စီမံသူတာဝန်အားလုံးကို ရုပ်သိမ်းပြီး လေ့လာသူ (Learner) အဖြစ် ပြန်ထားပါမည်။',
    selectedRolesSummary: 'သတ်မှတ်မည့် တာဝန်များ',
    noStaffRolesSelected: 'စီမံသူတာဝန် မရှိ (လေ့လာသူ)',
    noRecords: 'မှတ်တမ်း မရှိသေးပါ။',
    paginationLabel: 'စာမျက်နှာ ရွေးချယ်မှု',
    showingRange: '{from}–{to} / စုစုပေါင်း {total}',
    perPage: 'တစ်မျက်နှာလျှင်',
    firstPage: 'ပထမဆုံး စာမျက်နှာ',
    prevPage: 'ရှေ့စာမျက်နှာ',
    nextPage: 'နောက်စာမျက်နှာ',
    lastPage: 'နောက်ဆုံး စာမျက်နှာ',
    pageOf: 'စာမျက်နှာ {page} / {totalPages}',
    jumpToPage: 'စာမျက်နှာသို့',
    goToPage: 'သွားရန်',
    searchAudit: 'လုပ်ဆောင်ချက်၊ ID သို့မဟုတ် ပြုလုပ်သူဖြင့် ရှာရန်',
    clearAuditSearch: 'ရှာဖွေမှု ရှင်းရန်',

    // Register & Filters
    questionRegisterTitle: 'မေးခွန်းစာရင်း',
    newQuestionBtn: 'မေးခွန်းအသစ်',
    searchLabel: 'မေးခွန်း ရှာရန်',
    searchPlaceholder: 'မေးခွန်းစာသားဖြင့် ရှာရန်…',
    statusLabel: 'အခြေအနေ',
    typeLabel: 'မေးခွန်း အမျိုးအစား',
    difficultyLabel: 'အခက်အခဲ အဆင့်',
    subjectLabel: 'ဘာသာရပ်',
    tagLabel: 'အမှတ်အသား (Tag)',
    tagPlaceholder: 'ဥပမာ - bio, exam',
    allOption: 'အားလုံး',
    filterBtn: 'စစ်ထုတ်ရန်',
    clearFilterBtn: 'စစ်ထုတ်သတ်မှတ်ချက်များ ရှင်းရန်',
    selectedCount: '{limit} ခုအထိ ရွေးနိုင်သည် · {count} ခု ရွေးထားသည်',
    selectEligible: '{count} ခု ရွေးရန်',
    batchSubmitBtn: 'စစ်ဆေးရန် ပို့ရန်',
    batchAllowBtn: 'ရွေးထားသည်များ အတည်ပြုရန်',
    batchApprovePublishBtn: 'ရွေးထားသည်များ အတည်ပြုပြီး ထုတ်ဝေရန်',
    batchApprovePublishConfirm: 'ရွေးထားသည့် မေးခွန်း {count} ခုကို ယခု အတည်ပြုပြီး ထုတ်ဝေမည်လား။',
    batchPublishBtn: 'ရွေးထားသည်များ ထုတ်ဝေရန်',
    batchWorking: 'လုပ်ဆောင်နေသည်…',
    batchAllowConfirm: 'ရွေးထားသည့် မေးခွန်း {count} ခုကို ထုတ်ဝေနိုင်ရန် အတည်ပြုမည်လား။',
    batchPublishConfirm: 'ရွေးထားသည့် မေးခွန်း {count} ခုကို ယခု ထုတ်ဝေမည်လား။',
    batchAllowedNotice: 'မေးခွန်း {count} ခုကို အတည်ပြုပြီးပါပြီ။',
    batchPublishedNotice: 'မေးခွန်း {count} ခုကို ထုတ်ဝေပြီးပါပြီ။',
    refreshDashboard: 'ပြန်ဖွင့်ရန်',
    refreshingDashboard: 'ပြန်ဖွင့်နေသည်…',
    refreshQuestions: 'မေးခွန်းစာရင်း ပြန်ဖွင့်ရန်',
    noQuestionsFound: 'ကိုက်ညီသော မေးခွန်း မတွေ့ပါ',
    loadMoreBtn: 'နောက်ထပ် ဖော်ပြရန်',
    batchSubmittedNotice: 'မေးခွန်း {count} ခု စစ်ဆေးရန် ပို့ပြီးပါပြီ။',

    selectQuestion: 'ရွေးရန် — {prompt}',
    questionQueues: 'အခြေအနေအလိုက် မေးခွန်းများ',
    draftReadiness: 'မူကြမ်း ရေးသားပြီးစီးမှု',
    readyDrafts: 'ပို့ရန် အဆင်သင့်',
    missingExplanation: 'ရှင်းလင်းချက် လိုအပ်',
    assignedDrafts: 'ရေးသားသူထံ တာဝန်ပေးထား',
    clearSelection: 'ရွေးချယ်မှု ဖယ်ရန်',
    moreQuestionFilters: 'နောက်ထပ် စစ်ထုတ်ရန်',
    filterTopic: 'ခေါင်းစဉ်',
    browseSubjectLabel: 'ဘာသာရပ်',
    browseGradeLabel: 'အတန်း',
    browseChapterLabel: 'အခန်း',
    browseTypeLabel: 'မေးခွန်း အမျိုးအစား',
    browseSubsectionLabel: 'အပိုင်းခွဲ',
    browseOtherSubjects: 'အခြား',
    clearPathBtn: 'ရှင်းရန်',
    rankedBankBadge: 'ပြိုင်ပွဲ မေးခွန်းဘဏ်',

    // Question Editor Studio
    editorEditTitle: 'မေးခွန်း ပြင်ဆင်ရန်',
    editorNewTitle: 'မေးခွန်းအသစ် ဖန်တီးရန်',
    versionLabel: 'မူ',
    closeBtn: 'ပိတ်ရန်',
    previewBtn: 'အစမ်းကြည့်ရန်',
    historyBtn: 'ပြင်ဆင်မှု မှတ်တမ်း',
    relatedReportsBtn: 'သက်ဆိုင်ရာ တိုင်ကြားချက်များ',
    previewHeading: 'မေးခွန်း အစမ်းကြည့်ရန်',
    emptyChoiceNotice: '(အဖြေစာသား မရှိသေးပါ)',
    explanationPreviewLabel: 'ရှင်းလင်းချက် -',
    assignedToWriterNotice: 'ဤမူကြမ်းကို ရှင်းလင်းချက်ရေးသူအား တာဝန်ပေးထားသည်။',
    rankedCompetitionNotice: 'အဆင့်သတ်မှတ် ပြိုင်ပွဲသုံး မေးခွန်း ဖြစ်ပါသည်။',
    rankedOnlyCheckbox: 'အဆင့်သတ်မှတ် ပြိုင်ပွဲတွင်သာ သုံးရန်',
    subjectAndTopicLabel: 'ဘာသာရပ်နှင့် ခေါင်းစဉ်',
    selectTopicOption: 'ခေါင်းစဉ်ရွေးပါ',
    questionTypeLabel: 'မေးခွန်းအမျိုးအစား',
    questionDifficultyLabel: 'အခက်အခဲ အဆင့်',
    questionPromptLabel: 'မေးခွန်း စာသား',
    questionPromptPlaceholder: 'မေးခွန်းကို ရေးသားပါ…',
    checkDuplicatesBtn: 'မေးခွန်း ထပ်နေခြင်း ရှိမရှိ စစ်ရန်',
    duplicateFoundNotice: 'ဤမေးခွန်းနှင့် တူသော မှတ်တမ်း ရှိသည်။ မသိမ်းမီ စစ်ဆေးပါ။',
    noDuplicatesNotice: 'တူညီသော မေးခွန်း မတွေ့ပါ။',
    attachQuestionImage: 'မေးခွန်းပုံ ထည့်သွင်းရန်',
    attachExplanationImage: 'ရှင်းလင်းချက်ပုံ ထည့်သွင်းရန်',
    answerChoicesLegend: 'အဖြေ ရွေးချယ်စရာများ',
    singleChoiceHelp: 'အဖြေမှန် ၁ ခု ရွေးပါ',
    multipleChoiceHelp: 'အဖြေမှန် ၂ ခုနှင့်အထက် ရွေးပါ',
    addChoiceBtn: 'အဖြေ ရွေးချယ်စရာ ထပ်ထည့်ရန်',
    choicePlaceholder: 'အဖြေ {letter} ကို ဖြည့်ပါ…',
    removeChoiceBtn: 'ဖယ်ရန်',
    explanationLabel: 'ရှင်းလင်းချက်',
    explanationHelp: 'Markdown နှင့် $LaTeX$ သုံးနိုင်ပါသည်',
    explanationPlaceholder: 'အဖြေမှန်ရှင်းလင်းချက်ကို ရေးသားပါ…',
    tagsLabel: 'အမှတ်အသားများ',
    tagsHelp: 'ကော်မာဖြင့် ခွဲရေးပါ',
    tagsPlaceholder: 'ဥပမာ - bio, exam, 2026',
    referencesLabel: 'ကိုးကားချက်များ',
    referencesHelp: 'တစ်ကြောင်းလျှင် HTTPS လင့်ခ်တစ်ခု',
    referencesPlaceholder: 'https://example.com/reference',
    changeSummaryLabel: 'ပြင်ဆင်မှု အကျဉ်းချုပ်',
    changeSummaryPlaceholder: 'ဘာတွေ ပြင်ဆင်ခဲ့သလဲ…',
    reviewerNoteLabel: 'စစ်ဆေးသူ မှတ်ချက်',
    reviewerNotePlaceholder: 'ပြင်ဆင်ရန် လိုအပ်ချက်များ သို့မဟုတ် သုံးသပ်ချက်…',
    saveDraftBtn: 'မူကြမ်း သိမ်းရန်',
    submitReviewBtn: 'စစ်ဆေးရန် ပို့ရန်',
    requestChangesBtn: 'ပြင်ဆင်ချက် တောင်းရန်',
    approveBtn: 'အတည်ပြုရန်',
    approvePublishBtn: 'အတည်ပြုပြီး ထုတ်ဝေရန်',
    approvePublishConfirm: 'ဤမေးခွန်းကို ယခု အတည်ပြုပြီး ထုတ်ဝေမည်လား။',
    publishBtn: 'ထုတ်ဝေရန်',
    newRevisionBtn: 'မူကြမ်းအသစ် ဖန်တီးရန်',
    archiveBtn: 'မှတ်တမ်းသိမ်းရန်',
    otherReviewerMustApprove: 'အခြား စစ်ဆေးသူက အတည်ပြုရပါမည်။',
    archiveConfirm: 'ဤမေးခွန်းကို လေ့ကျင့်မှုစာရင်းမှ ဖယ်ရှားပြီး မှတ်တမ်းသိမ်းမည်လား။',
    unsavedWarning: 'မသိမ်းရသေးသော ပြင်ဆင်ချက်များကို ပယ်ဖျက်မည်လား။',
    assignWriterTitle: 'ရှင်းလင်းချက်ရေးရန် တာဝန်ပေးရန်',
    assignWriterIdLabel: 'ရေးသားသူ ID',
    assignWriterIdPlaceholder: 'ရေးသားသူ၏ UUID…',
    assignWriterNoteLabel: 'ရေးသားသူအတွက် မှတ်ချက်',
    assignWriterNotePlaceholder: 'ရှင်းလင်းချက်ရေးသားသူအတွက် မှတ်ချက်…',
    assignWriterBtn: 'တာဝန်ပေးရန်',

    saveAndSubmit: 'သိမ်းပြီး စစ်ဆေးရန် ပို့ရန်',
    saveAndSubmitFailed: 'မူကြမ်း သိမ်းထားပြီးပါပြီ။ စစ်ဆေးရန် မပို့နိုင်ပါ။',
    addExplanationBeforeReview: 'စစ်ဆေးရန် မပို့ခင် ရှင်းလင်းချက် ဖြည့်ပါ။',
    returnedFeedback: 'ပြင်ဆင်ရန် စစ်ဆေးသူ မှတ်ချက်',
    reviewFields: 'မေးခွန်း အသေးစိတ်',
    fillBlankAnswerLabel: 'အဖြေမှန် စာသား',
    fillBlankAnswerPlaceholder: 'ဥပမာ - spores',
    fillBlankAnswerHelp: 'လေ့လာသူများ ရိုက်ဖြေရမည့် စကားလုံး သို့မဟုတ် စကားစုအပြည့်ကို ထည့်ပါ။',
    fillBlankPreviewLabel: 'ရိုက်ဖြေရမည့် အဖြေမှန်',
    initialLetterAnswerLabel: 'အဖြေမှန် စကားလုံး (Initial Letter)',
    initialLetterAnswerPlaceholder: 'ဥပမာ - biodiversity',
    initialLetterAnswerHelp: 'လေ့လာသူများ Initial Letter မေးခွန်းအတွက် စကားလုံးအပြည့် ရိုက်ဖြေရမည့် အဖြေမှန်ကို ထည့်ပါ။',
    initialLetterPreviewLabel: 'ရိုက်ဖြေရမည့် Initial Letter အဖြေမှန်',
    subsectionLabel: 'အပိုင်းခွဲ (Subsection)',
    subsectionPlaceholder: 'ဥပမာ - 1.2',
    subsectionHelp: 'အခန်းအောက်ရှိ အပိုင်းခွဲ ရွေးပါ သို့မဟုတ် အသစ်ရိုက်ထည့်ပါ။',
    optionalFieldsLabel: 'အခြားအချက်အလက်များ (မဖြစ်မနေ မလို)',
    publishedEditBanner: 'ဤမေးခွန်းကို ထုတ်ဝေထားပါသည်။ ပြင်ဆင်ရန် မူကြမ်းအသစ် ဖွင့်ပါ။',
    archivedEditBanner: 'ဤမေးခွန်းကို မှတ်တမ်းသိမ်းထားပါသည်။ ပြင်ဆင်ရန် မူကြမ်းအသစ် ဖွင့်ပါ။',
    editPublishedBtn: 'မေးခွန်း ပြင်ဆင်ရန် (မူကြမ်းဖွင့်)',

    // Catalog
    catalogTitle: 'ဘာသာရပ်နှင့် ခေါင်းစဉ်များ',
    newSubjectHeading: 'ဘာသာရပ်အသစ် ထည့်သွင်းရန်',
    subjectNameLabel: 'ဘာသာရပ် အမည်',
    newTopicLabel: 'ခေါင်းစဉ်အသစ် ထည့်ရန်',
    topicNameLabel: 'ခေါင်းစဉ်အမည်',
    editSubjectNameLabel: 'ဘာသာရပ်အမည် ပြင်ဆင်ရန်',
    topicsCountBadge: 'ခေါင်းစဉ်',
    includedTopics: 'ပါဝင်သော ခေါင်းစဉ်များ',
    noTopics: 'ခေါင်းစဉ် မရှိသေးပါ',
    saveBtn: 'သိမ်းရန်',
    noSubjects: 'ဘာသာရပ် မရှိသေးပါ။',

    // Support
    supportTitle: 'အကူအညီ တောင်းဆိုမှုများ',
    supportFaqTitle: 'အကူအညီ အဖြေများ ပြင်ဆင်ရန်',
    supportFaqHelp: 'အက်ပ်အတွင်းရှိ အကြောင်းအရာများကိုသာ ညွှန်းပါ။ ငွေပေးချေမှု လင့်ခ်များ မထည့်ပါနှင့်။',
    supportFaqLoad: 'အဖြေများ ရယူရန်',
    supportFaqCategory: 'အကြောင်းအရာ',
    supportFaqLanguage: 'ဘာသာစကား',
    supportFaqAnswer: 'အဖြေ',
    supportFaqSave: 'အဖြေ သိမ်းရန်',
    supportFaqSaved: 'အဖြေ သိမ်းပြီးပါပြီ။',
    noTickets: 'လက်ရှိတွင် အကူအညီတောင်းဆိုမှု မရှိသေးပါ',
    accessLevel: 'အသုံးပြုခွင့်',
    responseLabel: 'အကြောင်းပြန်ချက်',
    replyBtn: 'အကြောင်းပြန်ရန်',
    replyInputLabel: 'အကြောင်းပြန်စာ ရေးသားပါ',
    replyPlaceholder: 'အသုံးပြုသူထံ အကြောင်းပြန်ကြားမည့် စာသား…',
    sendReplyBtn: 'အကြောင်းပြန်ပြီး တောင်းဆိုမှု ပိတ်ရန်',
    cancelBtn: 'ပယ်ဖျက်ရန်',
    prevPageBtn: 'ယခင်စာမျက်နှာ',
    nextPageBtn: 'နောက်စာမျက်နှာ',
  },

  en: {
    // Brand & Shell
    brandName: 'Reed',
    browserTitle: 'Reed | Admin',
    languageSelection: 'Language selection',
    useLightTheme: 'Use light theme',
    useDarkTheme: 'Use dark theme',
    adminBadge: 'ADMIN',
    mainNav: 'Main Navigation',
    signOut: 'Sign Out',
    skipContent: 'Skip to content',
    loading: 'Loading…',
    loadingSession: "Checking your sign-in…",
    loadingConnection: "Connecting to Reed Admin…",
    loadingDashboard: "Loading your dashboard…",
    loadingSessionWait: "Your sign-in is still being checked.",
    loadingServerWait: "The server can take a little longer to respond after a quiet period.",
    loadingTipTitle: "While you wait",
    loadingTipQueues: "Open the review or publishing queue directly from Work queues on the Dashboard.",
    loadingTipPublish: "Allow up to 20 questions at once. Approved questions will be ready to publish in the Approved queue.",
    loadingTipLinks: "Copy the page URL to return to a filtered queue or share it with an authorized teammate.",
    loadingPauseTips: "Pause tips",
    loadingResumeTips: "Resume tips",
    noPermissionTitle: 'Access Restricted',
    noPermissionDesc: 'This account does not have administrative permissions. Please contact an administrator.',
    retry: 'Retry',
    savedNotice: 'Saved successfully',

    // Sections
    navDashboard: 'Dashboard',
    navQuestions: 'Questions',
    navGrammar: 'Grammar notes',
    navCatalog: 'Subjects & Topics',
    navExplanations: 'Explanations',
    navReports: 'Reports',
    navCompetitions: 'Competitions',
    navPayments: 'Payments',
    navSupport: 'Support Desk',
    navPeople: 'Accounts',
    navAudit: 'Audit Log',
    navContent: 'Content',
    navOperations: 'Operations',
    navAdministration: 'Administration',

    // Login
    loginTitle: 'Sign in to Reed Admin',
    emailLabel: 'Email Address',
    emailPlaceholder: 'admin@example.com',
    passwordLabel: 'Password',
    passwordPlaceholder: '••••••••',
    signInBtn: 'Sign In',
    signingInBtn: 'Signing in…',
    continueWithGoogle: 'Continue with Google',
    orDivider: 'or',
    loginError: 'Unable to sign in. Please verify your email and password.',
    googleSignInError: 'Unable to sign in with Google. Please try again.',
    googlePopupBlocked: 'Sign-in popup was blocked by your browser. Please allow popups and try again.',
    googleDomainUnauthorized: 'This domain is not authorized for Google sign-in in Firebase Authentication.',
    adminOnlyLoginError: 'Only accounts with an assigned admin role can sign in to Reed Admin.',
    adminOnlyLoginHint: 'Only accounts with an assigned admin role can access this dashboard.',
    notConfigured: 'Connection not configured. Setup API and Firebase using admin-web/.env.example.',

    // Overview
    metricPublished: 'Published Questions',
    metricDrafts: 'Draft Questions',
    contentTotals: 'Question totals',
    metricReviewAction: 'Awaiting review',
    readyToPublish: 'Ready to publish',
    recentQuestions: 'Recently Updated Questions',
    noRecentQuestions: 'No recent questions to display.',
    myTasks: 'Work queues',
    taskExplanations: 'Explanations',
    taskReports: 'User Reports',
    totalOpenReports: 'Total Open Reports',
    accountActivity: 'Account activity',
    totalAccounts: 'Total accounts',
    totalAdmins: 'Total administrators',
    onlineToday: 'Online today',
    onlineTodayDetail: '{date} · Myanmar time',
    viewAccounts: 'View accounts',
    accountFilter: 'Account type',
    allAccounts: 'All accounts',
    adminsOnly: 'Administrators only',
    noAccounts: 'No accounts in this list yet.',
    noAccountName: 'No name available',
    noAccountEmail: 'No email available',
    searchAccounts: 'Search by name, email, or ID',
    searchAccountsButton: 'Search',
    clearAccountSearch: 'Clear search',
    manageAccountRole: 'Manage roles',
    confirmAccountRole: 'Set this account’s role to {role}?',
    superadminRole: 'Superadmin',
    questionEditorRole: 'Question Editor',
    questionAuthorRole: 'Question Author',
    notesAdminRole: 'Notes Admin',
    adminRole: 'Admin',
    learnerRole: 'Learner',
    newRole: 'New role',
    chooseRole: 'Choose a role',
    grantRole: 'Grant role',
    revokeRole: 'Revoke {role}',
    confirmRevokeRole: 'Revoke the {role} role from this account?',
    specialistRolesLabel: 'Specialist roles (combine 1 to 3)',
    specialistRolesHint: 'Check any combination of specialist roles to grant their combined permissions.',
    fullAccessRoleLabel: 'Full access role',
    superadminExclusiveHint: 'Selecting Superadmin replaces specialist roles and shows Superadmin only, because it already includes every permission.',
    questionEditorDesc: 'Edit, approve, publish, and archive existing questions; manage explanations and resolve question reports.',
    questionAuthorDesc: 'Create new public questions manually or via GitHub Import and publish own questions.',
    notesAdminDesc: 'Create, edit, publish, and archive Subject notes and Grammar notes.',
    superadminDesc: 'Full access to every desk, including payments, competitions, support, settings, and role management.',
    saveRoles: 'Save roles',
    removeAllRoles: 'Remove all roles',
    confirmSaveRolesTitle: 'Save role changes?',
    confirmSaveRolesDesc: 'This updates the account’s admin permissions immediately.',
    confirmRemoveAllRolesTitle: 'Remove all admin roles?',
    confirmRemoveAllRolesDesc: 'All staff roles will be revoked and this account will become a Learner immediately.',
    selectedRolesSummary: 'New roles',
    noStaffRolesSelected: 'No staff roles (Learner)',
    noRecords: 'No records yet.',
    paginationLabel: 'Pagination',
    showingRange: 'Showing {from}–{to} of {total}',
    perPage: 'Per page',
    firstPage: 'First page',
    prevPage: 'Previous page',
    nextPage: 'Next page',
    lastPage: 'Last page',
    pageOf: 'Page {page} of {totalPages}',
    jumpToPage: 'Jump to page',
    goToPage: 'Go',
    searchAudit: 'Search action, entity ID, or actor',
    clearAuditSearch: 'Clear search',

    // Register & Filters
    questionRegisterTitle: 'Question Register',
    newQuestionBtn: 'New Question',
    searchLabel: 'Search Questions',
    searchPlaceholder: 'Search by question prompt…',
    statusLabel: 'Status',
    typeLabel: 'Question Type',
    difficultyLabel: 'Difficulty',
    subjectLabel: 'Subject',
    tagLabel: 'Tag',
    tagPlaceholder: 'e.g. bio, exam',
    allOption: 'All',
    filterBtn: 'Filter',
    clearFilterBtn: 'Clear Filters',
    selectedCount: '{count} of {limit} selected',
    selectEligible: 'Select {count}',
    batchSubmitBtn: 'Submit for Review',
    batchAllowBtn: 'Allow selected',
    batchApprovePublishBtn: 'Approve and publish selected',
    batchApprovePublishConfirm: 'Approve and publish the selected questions ({count}) now?',
    batchPublishBtn: 'Publish selected',
    batchWorking: 'Applying…',
    batchAllowConfirm: 'Approve the selected questions ({count}) for publication?',
    batchPublishConfirm: 'Publish the selected questions ({count}) now?',
    batchAllowedNotice: '{count} approved',
    batchPublishedNotice: '{count} published',
    refreshDashboard: 'Refresh',
    refreshingDashboard: 'Refreshing…',
    refreshQuestions: 'Refresh questions',
    noQuestionsFound: 'No matching questions found.',
    loadMoreBtn: 'Load More',
    batchSubmittedNotice: '{count} sent for review',
    selectQuestion: 'Select {prompt}',
    questionQueues: 'Question queues',
    draftReadiness: 'Draft readiness',
    readyDrafts: 'Ready to submit',
    missingExplanation: 'Needs explanation',
    assignedDrafts: 'Assigned to a writer',
    clearSelection: 'Clear selection',
    moreQuestionFilters: 'More filters',
    filterTopic: 'Topic',
    browseSubjectLabel: 'Subject',
    browseGradeLabel: 'Grade',
    browseChapterLabel: 'Chapter',
    browseTypeLabel: 'Type',
    browseSubsectionLabel: 'Subsection',
    browseOtherSubjects: 'Other',
    clearPathBtn: 'Clear',
    rankedBankBadge: 'Ranked bank',

    // Question Editor Studio
    editorEditTitle: 'Question Editor',
    editorNewTitle: 'Create New Question',
    versionLabel: 'Version',
    closeBtn: 'Close',
    previewBtn: 'Preview',
    historyBtn: 'Revision History',
    relatedReportsBtn: 'Related Reports',
    previewHeading: 'Live Question Preview',
    emptyChoiceNotice: '(Empty answer option)',
    explanationPreviewLabel: 'Explanation -',
    assignedToWriterNotice: 'This draft has been assigned to an explanation writer.',
    rankedCompetitionNotice: 'Ranked competition question only.',
    rankedOnlyCheckbox: 'Use in ranked competitions only',
    subjectAndTopicLabel: 'Subject & Topic',
    selectTopicOption: 'Select a topic',
    questionTypeLabel: 'Question Type',
    questionDifficultyLabel: 'Difficulty',
    questionPromptLabel: 'Question Prompt',
    questionPromptPlaceholder: 'Enter the question text…',
    checkDuplicatesBtn: 'Check Duplicates',
    duplicateFoundNotice: 'A similar question exists in the database. Please verify before saving.',
    noDuplicatesNotice: 'No duplicate questions found.',
    attachQuestionImage: 'Attach Question Image',
    attachExplanationImage: 'Attach Explanation Image',
    answerChoicesLegend: 'Answer Choices',
    singleChoiceHelp: 'Select 1 correct answer',
    multipleChoiceHelp: 'Select 2 or more correct answers',
    addChoiceBtn: 'Add Answer Option',
    choicePlaceholder: 'Enter choice {letter}…',
    removeChoiceBtn: 'Remove',
    explanationLabel: 'Explanation',
    explanationHelp: 'Markdown and $LaTeX$ formulas are supported',
    explanationPlaceholder: 'Explain the reasoning behind the correct answer…',
    tagsLabel: 'Tags',
    tagsHelp: 'Separate with commas',
    tagsPlaceholder: 'e.g. bio, exam, 2026',
    referencesLabel: 'References',
    referencesHelp: 'One HTTPS link per line',
    referencesPlaceholder: 'https://example.com/reference',
    changeSummaryLabel: 'Change Summary',
    changeSummaryPlaceholder: 'What was modified in this revision…',
    reviewerNoteLabel: 'Reviewer Feedback',
    reviewerNotePlaceholder: 'Notes or requested adjustments…',
    saveDraftBtn: 'Save Draft',
    submitReviewBtn: 'Submit for Review',
    requestChangesBtn: 'Request Changes',
    approveBtn: 'Approve',
    approvePublishBtn: 'Approve and publish',
    approvePublishConfirm: 'Approve and publish this question now?',
    publishBtn: 'Publish',
    newRevisionBtn: 'Create New Revision',
    archiveBtn: 'Archive',
    otherReviewerMustApprove: 'Another reviewer must approve this question.',
    saveAndSubmit: 'Save & submit for review',
    saveAndSubmitFailed: 'The draft was saved. Submission for review failed.',
    addExplanationBeforeReview: 'Add an explanation before submitting for review.',
    returnedFeedback: 'Reviewer feedback',
    reviewFields: 'Question details',
    fillBlankAnswerLabel: 'Correct answer text',
    fillBlankAnswerPlaceholder: 'e.g. spores',
    fillBlankAnswerHelp: 'Learners type this exact word or phrase in practice mode.',
    fillBlankPreviewLabel: 'Expected typed answer',
    initialLetterAnswerLabel: 'Correct word (Initial Letter)',
    initialLetterAnswerPlaceholder: 'e.g. biodiversity',
    initialLetterAnswerHelp: 'Learners type the complete word matching the initial-letter prompt.',
    initialLetterPreviewLabel: 'Expected Initial Letter answer',
    subsectionLabel: 'Subsection',
    subsectionPlaceholder: 'e.g. 1.2',
    subsectionHelp: 'Pick an existing subsection for this chapter or type a new one.',
    optionalFieldsLabel: 'Optional details',
    publishedEditBanner: 'This question is live. Open a new draft to make changes.',
    archivedEditBanner: 'This question is archived. Open a new draft to edit and republish.',
    editPublishedBtn: 'Edit question (new draft)',
    archiveConfirm: 'Are you sure you want to archive this question and remove it from active practice?',
    unsavedWarning: 'You have unsaved changes. Discard them?',
    assignWriterTitle: 'Assign Explanation Writer',
    assignWriterIdLabel: 'Writer User ID',
    assignWriterIdPlaceholder: 'User UUID…',
    assignWriterNoteLabel: 'Assignment Note',
    assignWriterNotePlaceholder: 'Note for explanation author…',
    assignWriterBtn: 'Assign Task',

    // Catalog
    catalogTitle: 'Subjects & Topics',
    newSubjectHeading: 'Add New Subject',
    subjectNameLabel: 'Subject Name',
    newTopicLabel: 'Add New Topic',
    topicNameLabel: 'Topic Name',
    editSubjectNameLabel: 'Edit Subject Name',
    topicsCountBadge: 'topics',
    includedTopics: 'Included Topics',
    noTopics: 'No topics in this subject yet',
    saveBtn: 'Save',
    noSubjects: 'No subjects created yet.',

    // Support
    supportTitle: 'Support Desk Tickets',
    supportFaqTitle: 'Edit Help answers',
    supportFaqHelp: 'Refer learners to the relevant screen in the app. Leave out payment links.',
    supportFaqLoad: 'Load answers',
    supportFaqCategory: 'Topic',
    supportFaqLanguage: 'Language',
    supportFaqAnswer: 'Answer',
    supportFaqSave: 'Save answer',
    supportFaqSaved: 'Answer saved.',
    noTickets: 'No support requests found.',
    accessLevel: 'Access Level',
    responseLabel: 'Response',
    replyBtn: 'Reply',
    replyInputLabel: 'Write Response',
    replyPlaceholder: 'Enter your response to the user…',
    sendReplyBtn: 'Send Reply & Resolve',
    cancelBtn: 'Cancel',
    prevPageBtn: 'Previous Page',
    nextPageBtn: 'Next Page',
  },
};

export const localizedStatusText: Record<Language, Record<Status, string>> = {
  my: {
    DRAFT: 'မူကြမ်း',
    IN_REVIEW: 'စစ်ဆေးဆဲ',
    CHANGES_REQUESTED: 'ပြင်ဆင်ရန်',
    APPROVED: 'အတည်ပြုပြီး',
    PUBLISHED: 'ထုတ်ဝေပြီး',
    ARCHIVED: 'မှတ်တမ်းသိမ်းပြီး',
  },
  en: {
    DRAFT: 'Draft',
    IN_REVIEW: 'In Review',
    CHANGES_REQUESTED: 'Changes Requested',
    APPROVED: 'Approved',
    PUBLISHED: 'Published',
    ARCHIVED: 'Archived',
  },
};

export const localizedEffectiveTypeText: Record<Language, Record<EffectiveQuestionType, string>> = {
  my: {
    SINGLE_CHOICE: 'အဖြေမှန် တစ်ခုရွေး (MCQ)',
    FILL_BLANK: 'ကွက်လပ်ဖြည့်',
    TRUE_FALSE: 'မှန် / မှား',
    MULTIPLE_CHOICE: 'အဖြေမှန် အများရွေး',
  },
  en: {
    SINGLE_CHOICE: 'Multiple Choice (MCQ)',
    FILL_BLANK: 'Fill in the Blank',
    TRUE_FALSE: 'True / False',
    MULTIPLE_CHOICE: 'Multi-Select (2+)',
  },
};

export const localizedTypeText: Record<Language, Record<QuestionType, string>> = {
  my: {
    SINGLE_CHOICE: 'အဖြေမှန် တစ်ခုရွေး (MCQ)',
    MULTIPLE_CHOICE: 'အဖြေမှန် အများရွေး',
    TRUE_FALSE: 'မှန် / မှား',
  },
  en: {
    SINGLE_CHOICE: 'Multiple Choice (MCQ)',
    MULTIPLE_CHOICE: 'Multi-Select (2+)',
    TRUE_FALSE: 'True / False',
  },
};

export const localizedDifficultyText: Record<Language, Record<Difficulty, string>> = {
  my: { EASY: 'လွယ်', MEDIUM: 'အလယ်အလတ်', HARD: 'ခက်' },
  en: { EASY: 'Easy', MEDIUM: 'Medium', HARD: 'Hard' },
};

export const localizedReportReason: Record<Language, Record<string, string>> = {
  my: {
    WRONG_ANSWER: 'အဖြေမှား',
    UNCLEAR_QUESTION: 'မေးခွန်း မရှင်းလင်း',
    WRONG_EXPLANATION: 'ရှင်းလင်းချက် မမှန်ပါ',
    TYPO: 'စာလုံးပေါင်းမှား',
    DUPLICATE: 'မေးခွန်း ထပ်နေသည်',
    OTHER: 'အခြား',
  },
  en: {
    WRONG_ANSWER: 'Wrong Answer',
    UNCLEAR_QUESTION: 'Unclear Question',
    WRONG_EXPLANATION: 'Incorrect Explanation',
    TYPO: 'Typographical Error',
    DUPLICATE: 'Duplicate Question',
    OTHER: 'Other',
  },
};

export const localizedReportStatus: Record<Language, Record<string, string>> = {
  my: {
    OPEN: 'စစ်ဆေးရန်',
    RESOLVED: 'ဖြေရှင်းပြီး',
    REJECTED: 'ပယ်ချပြီး',
    DUPLICATE: 'ထပ်နေ',
    DISMISSED: 'ပယ်ချပြီး',
  },
  en: {
    OPEN: 'Open',
    RESOLVED: 'Resolved',
    REJECTED: 'Rejected',
    DUPLICATE: 'Duplicate',
    DISMISSED: 'Dismissed',
  },
};

export const localizedPriorityText: Record<Language, Record<string, string>> = {
  my: { LOW: 'နိမ့်', NORMAL: 'ပုံမှန်', HIGH: 'မြင့်' },
  en: { LOW: 'Low', NORMAL: 'Normal', HIGH: 'High' },
};

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: keyof Translations, params?: Record<string, string | number>) => string;
  statusText: Record<Status, string>;
  typeText: Record<QuestionType, string>;
  effectiveTypeText: Record<EffectiveQuestionType, string>;
  effectiveTypeLabel: (type: EffectiveQuestionType, english?: boolean) => string;
  difficultyText: Record<Difficulty, string>;
  reportReason: Record<string, string>;
  reportStatus: Record<string, string>;
  priorityText: Record<string, string>;
  formatDate: (iso: string) => string;
  localize: (copy: string, params?: CopyParameters) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

const STORAGE_KEY = 'admin_portal_language';

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'my') return saved;
    } catch {
      /* ignore */
    }
    return 'my';
  });

  const setLang = (nextLang: Language) => {
    setLangState(nextLang);
    try {
      localStorage.setItem(STORAGE_KEY, nextLang);
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = translations[lang].browserTitle;
  }, [lang]);

  const t = (key: keyof Translations, params?: Record<string, string | number>): string => {
    let text = translations[lang][key] ?? translations.my[key] ?? key;
    if (params) {
      Object.entries(params).forEach(([paramKey, paramVal]) => {
        text = text.replace(new RegExp(`\\{${paramKey}\\}`, 'g'), () => String(paramVal));
      });
    }
    return text;
  };

  const dateFormat = useMemo(() => new Intl.DateTimeFormat(lang === 'my' ? 'my-MM' : 'en-US',
    { dateStyle: 'medium', timeStyle: 'short' }), [lang]);

  const formatDate = (iso: string): string => {
    try {
      const date = new Date(iso);
      if (isNaN(date.getTime())) return iso;
      return dateFormat.format(date);
    } catch {
      return iso;
    }
  };

  const value: I18nContextValue = {
    lang,
    setLang,
    t,
    statusText: localizedStatusText[lang],
    typeText: localizedTypeText[lang],
    effectiveTypeText: localizedEffectiveTypeText[lang],
    effectiveTypeLabel: (type, english = false) =>
      type === 'FILL_BLANK' && english ? 'Initial Letter' : localizedEffectiveTypeText[lang][type],
    difficultyText: localizedDifficultyText[lang],
    reportReason: localizedReportReason[lang],
    reportStatus: localizedReportStatus[lang],
    priorityText: localizedPriorityText[lang],
    formatDate,
    localize: (copy, params) => localizeAdminCopy(lang, copy, params),
  };

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return context;
}

export function LanguageToggle({ className = '' }: { className?: string }) {
  const { lang, setLang, t } = useI18n();

  return (
    <div
      role="group"
      aria-label={t('languageSelection')}
      className={`inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold ${className}`}
    >
      <button
        type="button"
        aria-pressed={lang === 'my'}
        lang="my"
        onClick={() => setLang('my')}
        className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
          lang === 'my'
            ? 'bg-card text-blue-700 shadow-2xs font-bold'
            : 'text-slate-500 hover:text-slate-900'
        }`}
      >
        မြန်မာ
      </button>
      <button
        type="button"
        aria-pressed={lang === 'en'}
        lang="en"
        onClick={() => setLang('en')}
        className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
          lang === 'en'
            ? 'bg-card text-blue-700 shadow-2xs font-bold'
            : 'text-slate-500 hover:text-slate-900'
        }`}
      >
        English
      </button>
    </div>
  );
}
