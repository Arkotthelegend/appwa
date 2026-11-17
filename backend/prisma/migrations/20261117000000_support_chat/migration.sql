BEGIN;

ALTER TABLE "SupportFaq"
    ADD COLUMN "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    ADD COLUMN "question" TEXT,
    ADD COLUMN "keywords" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "status" TEXT NOT NULL DEFAULT 'DRAFT' CHECK ("status" IN ('DRAFT', 'IN_REVIEW', 'APPROVED', 'PUBLISHED', 'ARCHIVED')),
    ADD COLUMN "priority" INTEGER NOT NULL DEFAULT 0 CHECK ("priority" BETWEEN 0 AND 100),
    ADD COLUMN "legacyKey" TEXT;

UPDATE "SupportFaq" SET "question" = CASE
    WHEN "language" = 'my' THEN CASE "category"
        WHEN 'ACCOUNT' THEN 'အကောင့် ဝင်လို့မရပါ' WHEN 'ACCESS' THEN 'ပရီမီယံ အသုံးပြုခွင့်'
        WHEN 'REVIEW' THEN 'ငွေပေးချေမှု စစ်ဆေးချက်' ELSE 'အော့ဖ်လိုင်း လေ့ကျင့်ခြင်း' END
    ELSE CASE "category" WHEN 'ACCOUNT' THEN 'I cannot sign in' WHEN 'ACCESS' THEN 'Premium access'
        WHEN 'REVIEW' THEN 'Payment review status' ELSE 'Offline practice' END
END, "status" = 'PUBLISHED', "legacyKey" = "category" || ':' || "language", "priority" = 90;

ALTER TABLE "SupportFaq" ALTER COLUMN "question" SET NOT NULL,
    DROP CONSTRAINT "SupportFaq_pkey", ADD PRIMARY KEY ("id");
CREATE UNIQUE INDEX "SupportFaq_legacyKey_key" ON "SupportFaq" ("legacyKey");
CREATE INDEX "SupportFaq_status_language_priority_idx" ON "SupportFaq" ("status", "language", "priority");
CREATE INDEX "SupportFaq_search_idx" ON "SupportFaq"
    USING GIN (to_tsvector('simple', "question" || ' ' || "answer")) WHERE "status" = 'PUBLISHED';

INSERT INTO "SupportFaq" ("category", "language", "question", "answer", "keywords", "status", "priority", "legacyKey", "updatedAt") VALUES
 ('ACCOUNT','en','How do I create an account or sign in?','Use your email address and password on the Reed sign-in screen. If you cannot sign in, check your connection and email address. You can send a support ticket if the problem continues.',ARRAY['sign in','login','log in','register','account'],'PUBLISHED',70,'ACCOUNT:en',CURRENT_TIMESTAMP),
 ('ACCOUNT','my','အကောင့် ဖွင့်ရန် သို့မဟုတ် ဝင်ရန် ဘယ်လိုလုပ်ရမလဲ။','Reed အကောင့်ဝင်သည့် မျက်နှာပြင်တွင် အီးမေးလ်နှင့် စကားဝှက်ကို သုံးပါ။ ဝင်၍မရပါက အင်တာနက်နှင့် အီးမေးလ်လိပ်စာကို စစ်ပါ။ ပြဿနာ ဆက်ဖြစ်ပါက အကူအညီ တောင်းနိုင်ပါသည်။',ARRAY['အကောင့်','စကားဝှက်','login','sign in'],'PUBLISHED',70,'ACCOUNT:my',CURRENT_TIMESTAMP),
 ('ACCESS','en','Where can I see my Premium access?','Open Account access to see your current access, expiration and available content.',ARRAY['premium access','entitlement','membership'],'PUBLISHED',65,'ACCESS:en',CURRENT_TIMESTAMP),
 ('ACCESS','my','ပရီမီယံ အသုံးပြုခွင့်ကို ဘယ်မှာကြည့်ရမလဲ။','လက်ရှိ အသုံးပြုခွင့်၊ သက်တမ်းနှင့် ဖွင့်ထားသော အကြောင်းအရာများကို အကောင့် အသုံးပြုခွင့်တွင် ကြည့်နိုင်ပါသည်။',ARRAY['ပရီမီယံ','သက်တမ်း','premium'],'PUBLISHED',65,'ACCESS:my',CURRENT_TIMESTAMP),
 ('REVIEW','en','Where can I see my payment review status?','Open Help and choose Review status to see updates for your own account.',ARRAY['review status','payment review','receipt status'],'PUBLISHED',60,'REVIEW:en',CURRENT_TIMESTAMP),
 ('REVIEW','my','ငွေပေးချေမှု စစ်ဆေးချက်ကို ဘယ်မှာကြည့်ရမလဲ။','အကူအညီတွင် စစ်ဆေးမှု အခြေအနေကို ရွေးပြီး သင့်အကောင့်၏ နောက်ဆုံးရ အခြေအနေကို ကြည့်နိုင်ပါသည်။',ARRAY['စစ်ဆေးမှု','ငွေပေးချေမှု','payment review'],'PUBLISHED',60,'REVIEW:my',CURRENT_TIMESTAMP),
 ('APP','en','How do I download questions for offline practice?','Open Offline Library and download an available question pack while connected. Open that pack to practise offline.',ARRAY['download','offline','question pack'],'PUBLISHED',80,'APP:en',CURRENT_TIMESTAMP),
 ('APP','my','အော့ဖ်လိုင်း လေ့ကျင့်ရန် မေးခွန်းတွေ ဘယ်လိုရယူရမလဲ။','အင်တာနက် ချိတ်ဆက်ထားချိန်တွင် အော့ဖ်လိုင်း စာကြည့်တိုက်မှ မေးခွန်းအစုကို ဒေါင်းလုဒ်လုပ်ပါ။ အင်တာနက် မရှိချိန်တွင် ထိုမေးခွန်းအစုကို ဖွင့်၍ လေ့ကျင့်နိုင်ပါသည်။',ARRAY['အော့ဖ်လိုင်း','ဒေါင်းလုဒ်','မေးခွန်းအစု','offline'],'PUBLISHED',80,'APP:my',CURRENT_TIMESTAMP),
 ('APP','en','When does offline progress sync?','Reed keeps offline answers on your device until it can reach the server. Reconnect and open Reed to check sync status.',ARRAY['sync','synchronization','progress','offline'],'PUBLISHED',55,NULL,CURRENT_TIMESTAMP),
 ('APP','my','အော့ဖ်လိုင်း လေ့ကျင့်မှုကို ဘယ်အချိန် ချိန်ကိုက်မလဲ။','အင်တာနက် မရသေးချိန်တွင် အဖြေများကို ဖုန်းထဲမှာ သိမ်းထားပါသည်။ အင်တာနက် ပြန်ချိတ်ပြီး Reed ကို ဖွင့်ကာ ချိန်ကိုက်မှု အခြေအနေကို စစ်ပါ။',ARRAY['ချိန်ကိုက်','တိုးတက်မှု','sync','အော့ဖ်လိုင်း'],'PUBLISHED',55,NULL,CURRENT_TIMESTAMP),
 ('APP','en','How do I start Normal Practice?','Choose Normal Practice, select a subject and topics, choose the number of questions, then start the session.',ARRAY['normal practice','practice session','subject'],'PUBLISHED',50,NULL,CURRENT_TIMESTAMP),
 ('APP','my','ပုံမှန် လေ့ကျင့်မှု ဘယ်လိုစမလဲ။','ပုံမှန် လေ့ကျင့်မှုကို ရွေးပါ။ ဘာသာရပ်၊ ခေါင်းစဉ်နှင့် မေးခွန်းအရေအတွက်ကို ရွေးပြီး စတင်ပါ။',ARRAY['ပုံမှန် လေ့ကျင့်','ဘာသာရပ်','normal practice'],'PUBLISHED',50,NULL,CURRENT_TIMESTAMP),
 ('APP','en','How does a Pressure Exam work?','Choose Pressure Exam to start a timed session. The server enforces the deadline. Reconnect as soon as possible if your connection drops during the exam.',ARRAY['pressure exam','timed exam','timer','deadline'],'PUBLISHED',45,NULL,CURRENT_TIMESTAMP),
 ('APP','my','အချိန်ကန့်သတ် စာမေးပွဲ ဘယ်လိုဖြေရမလဲ။','အချိန်ကန့်သတ် စာမေးပွဲကို ရွေးပြီး စတင်ပါ။ အချိန်ကုန်ဆုံးမှုကို ဆာဗာက သတ်မှတ်သည်။ ဖြေနေစဉ် လိုင်းပြတ်ပါက အင်တာနက်ကို အမြန်ပြန်ချိတ်ပါ။',ARRAY['စာမေးပွဲ','အချိန်ကန့်သတ်','pressure exam','timer'],'PUBLISHED',45,NULL,CURRENT_TIMESTAMP),
 ('APP','en','How do Elo and leaderboards work?','Daily and weekly leaderboards use verified competition results. Elo changes after eligible results are finalized. Open Leaderboard for your current rank.',ARRAY['leaderboard','rank','elo','competition'],'PUBLISHED',40,NULL,CURRENT_TIMESTAMP),
 ('APP','my','Elo နှင့် အဆင့်ဇယားကို ဘယ်လိုတွက်သလဲ။','နေ့စဉ်နှင့် အပတ်စဉ် အဆင့်ဇယားများကို အတည်ပြုပြီး ပြိုင်ပွဲရလဒ်များဖြင့် တွက်ပါသည်။ သတ်မှတ်ချက်ပြည့်မီသော ရလဒ်များ အပြီးသတ်ပြီးနောက် Elo ပြောင်းလဲပါသည်။ အဆင့်ဇယားတွင် သင့်အဆင့်ကို ကြည့်ပါ။',ARRAY['အဆင့်ဇယား','ပြိုင်ပွဲ','elo','leaderboard'],'PUBLISHED',40,NULL,CURRENT_TIMESTAMP),
 ('APP','en','Why is Reed loading slowly?','Check your internet connection. If the server is waking up, wait briefly and retry. If the problem continues, send a support ticket with the screen name and what happened.',ARRAY['slow','loading','connection','technical','timeout'],'PUBLISHED',35,NULL,CURRENT_TIMESTAMP),
 ('APP','my','Reed ဖွင့်တာ ဘာကြောင့် ကြာနေတာလဲ။','အင်တာနက် ချိတ်ဆက်မှုကို စစ်ပါ။ ဆာဗာ စတင်နေပါက ခဏစောင့်ပြီး ပြန်စမ်းပါ။ ဆက်ဖြစ်ပါက မျက်နှာပြင်အမည်နှင့် ဖြစ်ပျက်ပုံကို ဖော်ပြပြီး အကူအညီ တောင်းပါ။',ARRAY['လိုင်း','ချိတ်ဆက်မှု','ကြာ','loading','connection'],'PUBLISHED',35,NULL,CURRENT_TIMESTAMP)
ON CONFLICT ("legacyKey") DO NOTHING;

ALTER TABLE "SupportTicket" ADD COLUMN "assignedToId" UUID REFERENCES "AppUser"("id") ON DELETE SET NULL,
    ADD COLUMN "status" TEXT NOT NULL DEFAULT 'OPEN' CHECK ("status" IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
    ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;
UPDATE "SupportTicket" SET "status" = 'RESOLVED' WHERE "closedAt" IS NOT NULL;
CREATE INDEX "SupportTicket_status_createdAt_idx" ON "SupportTicket" ("status", "createdAt");

CREATE TABLE "SupportConversation" (
    "id" UUID PRIMARY KEY, "userId" UUID NOT NULL REFERENCES "AppUser"("id") ON DELETE CASCADE,
    "updatedAt" TIMESTAMP(3) NOT NULL, "deletedAt" TIMESTAMP(3)
);
CREATE INDEX "SupportConversation_userId_updatedAt_idx" ON "SupportConversation" ("userId", "updatedAt");
CREATE TABLE "SupportMessage" (
    "id" UUID PRIMARY KEY, "conversationId" UUID NOT NULL REFERENCES "SupportConversation"("id") ON DELETE CASCADE,
    "requestId" UUID NOT NULL, "question" TEXT NOT NULL, "answer" TEXT,
    "source" TEXT NOT NULL DEFAULT 'PENDING', "notice" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "SupportMessage_conversationId_requestId_key" ON "SupportMessage" ("conversationId", "requestId");
CREATE INDEX "SupportMessage_conversationId_createdAt_idx" ON "SupportMessage" ("conversationId", "createdAt");
CREATE INDEX "SupportMessage_createdAt_idx" ON "SupportMessage" ("createdAt");
CREATE TABLE "SupportAiUsage" (
    "id" UUID PRIMARY KEY, "userId" UUID REFERENCES "AppUser"("id") ON DELETE SET NULL,
    "outcome" TEXT NOT NULL DEFAULT 'PENDING', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "SupportAiUsage_createdAt_idx" ON "SupportAiUsage" ("createdAt");
CREATE INDEX "SupportAiUsage_userId_createdAt_idx" ON "SupportAiUsage" ("userId", "createdAt");
CREATE TABLE "SupportAiConfig" (
    "id" TEXT PRIMARY KEY CHECK ("id" = 'support'), "enabled" BOOLEAN NOT NULL DEFAULT true,
    "cooldownUntil" TIMESTAMP(3), "lastPrunedAt" TIMESTAMP(3)
);
INSERT INTO "SupportAiConfig" ("id") VALUES ('support');

COMMIT;
