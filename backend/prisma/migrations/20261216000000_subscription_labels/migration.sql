-- Only update published stock answers that still match their original copy.
WITH stock(category, language, revision, answer) AS (
  VALUES
    ('ACCESS', 'en', 1, 'Open Account access to see your current access, expiration and available content.'),
    ('ACCESS', 'my', 1, 'လက်ရှိ အသုံးပြုခွင့်၊ သက်တမ်းနှင့် ဖွင့်ထားသော အကြောင်းအရာများကို အကောင့် အသုံးပြုခွင့်တွင် ကြည့်နိုင်ပါသည်။'),
    ('ACCESS', 'en', 1, 'Open Account access on the same Reed account and refresh while online. Check that the active grant covers the subject or question pack and has not expired. If a review was approved but the expected access is missing after refreshing, use Request support and say which content is locked.'),
    ('ACCESS', 'my', 1, 'အင်တာနက်ချိတ်ပြီး အရင် Reed အကောင့်ရဲ့ အကောင့် အသုံးပြုခွင့်ကို ဖွင့်ကာ ပြန်စစ်ပါ။ လက်ရှိခွင့်ပြုချက်က ဖွင့်ချင်တဲ့ ဘာသာရပ် သို့မဟုတ် မေးခွန်းအစုကို အကျုံးဝင်လား၊ သက်တမ်းကုန်လား ကြည့်ပါ။ အတည်ပြုပြီးနောက် ပြန်စစ်တာတောင် မရရင် ဘာအကြောင်းအရာ ပိတ်နေတာလဲ ရေးပြီး အကူအညီ တောင်းပါ။'),
    ('REVIEW', 'en', 2, 'For a KPay reference submitted in Reed, open KPay payment history in Account access and read the reviewer’s feedback. If a reference was rejected and needs correcting, submit the corrected reference. If more information was requested on an older submission, open its original record or ask support. Keep receipts and payment identifiers out of chat.'),
    ('REVIEW', 'my', 2, 'Reed ထဲမှာ KPay ငွေလွှဲအမှတ် တင်ခဲ့ရင် အကောင့် အသုံးပြုခွင့်ထဲက KPay ငွေပေးချေမှု မှတ်တမ်းမှာ စစ်ဆေးသူရဲ့ မှတ်ချက်ကို ဖတ်ပါ။ ပယ်ချခံရပြီး အမှတ် ပြင်ဖို့ လိုရင် မှန်ကန်တဲ့ ငွေလွှဲအမှတ်ကို ပြန်တင်ပါ။ အရင်တင်ထားတဲ့ မှတ်တမ်းမှာ အချက်အလက် ထပ်တောင်းရင် မူလမှတ်တမ်းကို ဖွင့်ပါ သို့မဟုတ် အကူအညီ တောင်းပါ။ Chat ထဲမှာ ပြေစာနဲ့ ငွေလွှဲအမှတ်တွေ မထည့်ပါနဲ့။')
)
UPDATE "SupportFaq" AS faq
SET "answer" = replace(replace(faq."answer", 'Account access', 'Subscriptions'),
                       'အကောင့် အသုံးပြုခွင့်', 'စာရင်းသွင်းမှုများ'),
    "version" = faq."version" + 1, "updatedAt" = CURRENT_TIMESTAMP
FROM stock
WHERE faq."category"::text = stock.category AND faq."language"::text = stock.language
  AND faq."status" = 'PUBLISHED' AND faq."version" = stock.revision
  AND faq."answer" = stock.answer;
