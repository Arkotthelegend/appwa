BEGIN;

CREATE TYPE "PaymentSubmissionSource" AS ENUM ('SCREENSHOT', 'ANDROID_REFERENCE');
ALTER TABLE "PaymentSubmission" ADD COLUMN "source" "PaymentSubmissionSource" NOT NULL DEFAULT 'SCREENSHOT';
ALTER TABLE "PaymentSubmission" ADD CONSTRAINT "PaymentSubmission_android_reference_check"
  CHECK ("source" <> 'ANDROID_REFERENCE' OR ("claimedReference" IS NOT NULL AND "submittedAt" IS NOT NULL));

CREATE OR REPLACE FUNCTION "payment_preserve_submission"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'APPROVED' OR
     (NEW."productSnapshot", NEW."amountExpectedMmk", NEW."recipientId", NEW."productId", NEW."userId", NEW."paymentMethod", NEW."source")
     IS DISTINCT FROM
     (OLD."productSnapshot", OLD."amountExpectedMmk", OLD."recipientId", OLD."productId", OLD."userId", OLD."paymentMethod", OLD."source") OR
     (OLD.status <> 'DRAFT' AND
       (NEW."amountClaimedMmk", NEW."paymentDate", NEW."claimedReference", NEW."submittedAt")
       IS DISTINCT FROM (OLD."amountClaimedMmk", OLD."paymentDate", OLD."claimedReference", OLD."submittedAt")) THEN
    RAISE EXCEPTION 'Payment terms or completed approval cannot be modified';
  END IF;
  RETURN NEW;
END;
$$;

WITH corrections(language, question, original_answer, revised_answer) AS (
  VALUES
    ('en', 'What does More information needed or Rejected mean in payment review?',
     'Open the review details for the reviewer’s feedback. If more information is requested, use the existing record in the official Reed payment portal to supply what was requested. If it was rejected or you cannot see the details, ask support. Keep receipts and payment identifiers out of chat.',
     'For a KPay reference submitted in Reed, open KPay payment history in Account access and read the reviewer’s feedback. If a reference was rejected and needs correcting, submit the corrected reference. If more information was requested on an older submission, open its original record or ask support. Keep receipts and payment identifiers out of chat.'),
    ('my', 'ငွေပေးချေမှု စစ်ဆေးချက်မှာ အချက်အလက်ထပ်လိုတယ်၊ ပယ်ချတယ်ဆိုတာ ဘာလဲ။',
     'စစ်ဆေးချက် အသေးစိတ်မှာ စစ်ဆေးသူရဲ့ မှတ်ချက်ကို ကြည့်ပါ။ အချက်အလက် ထပ်တောင်းထားရင် Reed ရဲ့ တရားဝင် ငွေပေးချေမှု ဝဘ်စာမျက်နှာက ရှိပြီးသား မှတ်တမ်းထဲမှာ တောင်းထားတာကို ဖြည့်ပါ။ ပယ်ချခံရရင် သို့မဟုတ် အသေးစိတ် မမြင်ရရင် အကူအညီ တောင်းပါ။ Chat ထဲမှာ ငွေလွှဲမှတ်တမ်း ပုံနဲ့ အမှတ်တွေ မထည့်ပါနဲ့။',
     'Reed ထဲမှာ KPay ငွေလွှဲအမှတ် တင်ခဲ့ရင် အကောင့် အသုံးပြုခွင့်ထဲက KPay ငွေပေးချေမှု မှတ်တမ်းမှာ စစ်ဆေးသူရဲ့ မှတ်ချက်ကို ဖတ်ပါ။ ပယ်ချခံရပြီး အမှတ် ပြင်ဖို့ လိုရင် မှန်ကန်တဲ့ ငွေလွှဲအမှတ်ကို ပြန်တင်ပါ။ အရင်တင်ထားတဲ့ မှတ်တမ်းမှာ အချက်အလက် ထပ်တောင်းရင် မူလမှတ်တမ်းကို ဖွင့်ပါ သို့မဟုတ် အကူအညီ တောင်းပါ။ Chat ထဲမှာ ပြေစာနဲ့ ငွေလွှဲအမှတ်တွေ မထည့်ပါနဲ့။')
)
UPDATE "SupportFaq" AS faq
SET "answer" = corrections.revised_answer, "version" = faq."version" + 1, "updatedAt" = CURRENT_TIMESTAMP
FROM corrections
WHERE faq."category" = 'REVIEW' AND faq."language" = corrections.language
  AND faq."status" = 'PUBLISHED' AND faq."version" = 1
  AND faq."question" = corrections.question AND faq."answer" = corrections.original_answer;

COMMIT;
