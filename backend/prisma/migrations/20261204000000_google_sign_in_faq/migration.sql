-- Refresh only the original published FAQ entries. Preserve staff revisions.
WITH updates("legacyKey", "answer", "keyword") AS (
  VALUES
    ('ACCOUNT:en', 'On the Reed sign-in screen, tap Continue with Google if your build offers it. You can also sign in or create an account with your Reed email and password. If you already have an account, use your original sign-in method. Check your connection or contact support if you still cannot sign in.', 'continue with google'),
    ('ACCOUNT:my', 'Reed အကောင့်ဝင်သည့် မျက်နှာပြင်တွင် «Google ဖြင့် ဆက်လုပ်ရန်» ပေါ်ပါက နှိပ်နိုင်ပါသည်။ Reed အီးမေးလ်နှင့် စကားဝှက်ဖြင့်လည်း အကောင့်ဝင်နိုင်သလို အကောင့်ဖွင့်နိုင်ပါသည်။ အကောင့်ရှိပြီးသားဆိုလျှင် မူလ အကောင့်ဝင်နည်းကို သုံးပါ။ ဝင်၍မရပါက အင်တာနက် ချိတ်ဆက်မှုကို စစ်ပါ သို့မဟုတ် အကူအညီ တောင်းပါ။', 'google ဖြင့် ဆက်လုပ်ရန်')
)
UPDATE "SupportFaq" AS faq
SET "answer" = updates."answer",
    "keywords" = array_append(faq."keywords", updates."keyword"),
    "version" = faq."version" + 1,
    "updatedAt" = CURRENT_TIMESTAMP
FROM updates
WHERE faq."legacyKey" = updates."legacyKey"
  AND faq."category" = 'ACCOUNT' AND faq."status" = 'PUBLISHED' AND faq."version" = 1;
