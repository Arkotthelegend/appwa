import { matchingGuides, supportGuides } from './support-guides';
import type { FaqLanguage } from './support-knowledge';

const lessons = [
  {
    topic: /^(?:active recall|retrieval practice|စာမကြည့်ဘဲ ပြန်ဖြေ(?:နည်း)?)$/u,
    en: 'Try closing your notes and answering one question from memory. Check the answer, mark the part you missed, then try it again tomorrow.',
    my: 'စာအုပ်ပိတ်ပြီး မေးခွန်းတစ်ခုကို မှတ်မိသလောက် ဖြေကြည့်ပါ။ ပြီးရင် အဖြေတိုက်ကြည့်ပြီး လွတ်သွားတဲ့အချက်ကို မှတ်ထားပါ။ မနက်ဖြန် အဲဒီမေးခွန်းကို ပြန်ဖြေကြည့်ပါ။',
  },
  {
    topic: /^(?:spaced repetition|how (?:do i|to) remember what i study|စာမမေ့အောင် ဘယ်လိုလုပ်ရမလဲ)$/u,
    en: 'Spread your reviews out. For example, test yourself today, tomorrow, and again in three days. Bring a question back sooner if you miss it.',
    my: 'စာပြန်ကြည့်တဲ့အချိန်တွေကို ခွာထားပါ။ ဥပမာ ဒီနေ့ ဖတ်ထားတာကို မနက်ဖြန် တစ်ကြိမ်၊ နောက်သုံးရက်မှာ တစ်ကြိမ် စာမကြည့်ဘဲ ပြန်ဖြေကြည့်ပါ။ မှားတဲ့မေးခွန်းကိုတော့ စောစော ပြန်လေ့ကျင့်ပါ။',
  },
  {
    topic: /^(?:study plan|study schedule|how (?:do i|to) plan my study time|စာကျက်ချိန်ဇယား|စာကျက်ချိန် ဘယ်လိုခွဲရမလဲ)$/u,
    en: 'For a 20-minute study session, pick one topic. Spend 5 minutes recalling what you know, 10 minutes on practice questions, and 5 minutes correcting one mistake. Start your next session with that question.',
    my: 'မိနစ် ၂၀ စာကျက်ဖို့ ခေါင်းစဉ်တစ်ခု ရွေးပါ။ ပထမ ၅ မိနစ်မှာ မှတ်မိတာတွေ ပြန်စဉ်းစားပါ။ ၁၀ မိနစ် မေးခွန်းဖြေပြီး နောက်ဆုံး ၅ မိနစ်မှာ မှားခဲ့တဲ့ အဖြေတစ်ခုကို ပြန်စစ်ပါ။ နောက်တစ်ကြိမ် အဲဒီမေးခွန်းကနေ စပါ။',
  },
] as const;

function arithmetic(message: string, language: FaqLanguage) {
  const digits = message.trim().normalize('NFKC').replace(/[၀-၉]/gu, digit => String(digit.charCodeAt(0) - 0x1040));
  const parts = /^(?:what(?:'s| is)\s+|calculate\s+)?(-?\d{1,5})\s*([+*/×÷−-])\s*(-?\d{1,5})\s*(?:=|ဘယ်လောက်လဲ)?\s*[?။]?$/iu.exec(digits);
  if (!parts?.[2]) return;
  const a = Number(parts[1]), b = Number(parts[3]), op = parts[2];
  let result: number;
  switch (op) {
    case '+': result = a + b; break;
    case '-': case '−': result = a - b; break;
    case '*': case '×': result = a * b; break;
    default:
      if (!b) return language === 'my' ? 'သုညနဲ့ စားလို့ မရပါဘူး။' : 'Division by zero is undefined.';
      result = a / b;
  }
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 6, useGrouping: false });
  const relation = Number(result.toFixed(6)) === result ? '=' : '≈';
  return `${number.format(a)} ${op} ${number.format(b)} ${relation} ${number.format(result)}`;
}

export function localStudyAnswer(message: string, normalized: string, language: FaqLanguage) {
  const topic = normalized.replace(/^(?:what is|what s|explain|give me a|make me a) /u, '').replace(/\s*ဆိုတာဘာလဲ$/u, '');
  return arithmetic(message, language) ?? lessons.find(lesson => lesson.topic.test(topic))?.[language];
}

export function clarifyFragment(normalized: string, language: FaqLanguage) {
  const titles = matchingGuides(normalized).map(id => supportGuides[id].title[language]);
  if (titles.length >= 2) return language === 'my'
    ? `“${titles[0]}” နဲ့ “${titles[1]}” ထဲက ဘယ်အကြောင်းကို အရင် သိချင်လဲ။`
    : `Which would you like help with first: “${titles[0]}” or “${titles[1]}”?`;
  if (titles.length === 1) return language === 'my'
    ? `“${titles[0]}” အကြောင်း မေးချင်တာလား။ ဘယ်အဆင့်မှာ အခက်အခဲ ကြုံနေရလဲ။`
    : `Are you asking about “${titles[0]}”? Which step are you stuck on?`;
  if (normalized.length <= 3 || /^(?:[bcdfghjklmnpqrstvwxyz]{4,}|asdf[a-z]*|qwerty[a-z]*|(.)\1{3,})$/u.test(normalized)) {
    return language === 'my' ? 'ဘာကို ဆိုလိုလဲ နည်းနည်း ထပ်ပြောပြပါလား။ “အကောင့်ဝင်မရဘူး”၊ “စာမေးပွဲ” လို စကားလုံးတိုတိုနဲ့လည်း မေးနိုင်ပါတယ်။'
      : 'Could you give me a word or two about what you need? For example, “cannot sign in” or “timed exam”.';
  }
}
