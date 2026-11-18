-- Correct only the original, unedited navigation answers. Preserve staff revisions and publication state.
UPDATE "SupportFaq" AS faq
SET "answer" = fixes.corrected,
    "question" = COALESCE(fixes."correctedQuestion", faq."question"),
    "version" = faq."version" + 1,
    "updatedAt" = CURRENT_TIMESTAMP
FROM (VALUES
  ('en', 'How do I start Normal Practice?',
   'Choose Normal Practice, select a subject and topics, choose the number of questions, then start the session.',
   'On Today, tap Start practice. Select a subject and choose topics, or leave topics blank to include all of them. Set up the session and tap Start practice.', NULL),
  ('my', 'ပုံမှန် လေ့ကျင့်မှု ဘယ်လိုစမလဲ။',
   'ပုံမှန် လေ့ကျင့်မှုကို ရွေးပါ။ ဘာသာရပ်၊ ခေါင်းစဉ်နှင့် မေးခွန်းအရေအတွက်ကို ရွေးပြီး စတင်ပါ။',
   'ယနေ့မှာ ပုံမှန် လေ့ကျင့်ရန်ကို နှိပ်ပါ။ ဘာသာရပ်နဲ့ ခေါင်းစဉ်တွေကို ရွေးပါ။ ခေါင်းစဉ် မရွေးရင် အားလုံး ပါဝင်ပါမယ်။ သတ်မှတ်ချက်တွေ ရွေးပြီး လေ့ကျင့်မှု စတင်ရန်ကို နှိပ်ပါ။', NULL),
  ('en', 'How does a Pressure Exam work?',
   'Choose Pressure Exam to start a timed session. The server enforces the deadline. Reconnect as soon as possible if your connection drops during the exam.',
   'While online, open Today and tap Timed exam. Select a subject and topics, then set up the exam and tap Start exam. The server enforces the deadline. If your connection drops, reconnect as soon as possible.',
   'How does a Timed exam work?'),
  ('my', 'အချိန်ကန့်သတ် စာမေးပွဲ ဘယ်လိုဖြေရမလဲ။',
   'အချိန်ကန့်သတ် စာမေးပွဲကို ရွေးပြီး စတင်ပါ။ အချိန်ကုန်ဆုံးမှုကို ဆာဗာက သတ်မှတ်သည်။ ဖြေနေစဉ် လိုင်းပြတ်ပါက အင်တာနက်ကို အမြန်ပြန်ချိတ်ပါ။',
   'အင်တာနက် ချိတ်ပြီး ယနေ့မှာ အချိန်ကန့်သတ် စာမေးပွဲကို နှိပ်ပါ။ ဘာသာရပ်၊ ခေါင်းစဉ်နဲ့ သတ်မှတ်ချက်တွေ ရွေးပြီး စာမေးပွဲ စတင်ရန်ကို နှိပ်ပါ။ ဖြေနေစဉ် လိုင်းပြတ်ရင် အင်တာနက်ကို အမြန်ပြန်ချိတ်ပါ။', NULL),
  ('my', 'အော့ဖ်လိုင်း လေ့ကျင့်ရန် မေးခွန်းတွေ ဘယ်လိုရယူရမလဲ။',
   'အင်တာနက် ချိတ်ဆက်ထားချိန်တွင် အော့ဖ်လိုင်း စာကြည့်တိုက်မှ မေးခွန်းအစုကို ဒေါင်းလုဒ်လုပ်ပါ။ အင်တာနက် မရှိချိန်တွင် ထိုမေးခွန်းအစုကို ဖွင့်၍ လေ့ကျင့်နိုင်ပါသည်။',
   'အင်တာနက် ချိတ်ပြီး လေ့လာရန် → အော့ဖ်လိုင်း မေးခွန်းများကို ဖွင့်ပါ။ ဒေါင်းလုဒ်ရနိုင်သော အစုများထဲက အစုတစ်ခုကို ဖွင့်ပြီး ဒေါင်းလုဒ်လုပ်ရန်ကို နှိပ်ပါ။ ပြီးရင် သိမ်းထားတဲ့ အစုကို ဖွင့်ပြီး အင်တာနက်မရှိဘဲ ဖြေနိုင်ပါတယ်။', NULL)
) AS fixes(language, question, original, corrected, "correctedQuestion")
WHERE faq."category" = 'APP' AND faq."status" = 'PUBLISHED' AND faq."version" = 1
  AND faq."language" = fixes.language AND faq."question" = fixes.question AND faq."answer" = fixes.original;
