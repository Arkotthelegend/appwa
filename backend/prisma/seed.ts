import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { seedRoles } from './roles';

const db = new PrismaClient();
const samples = [
  {
    id: '4ef77998-e727-4626-8cdc-5b7d483c5791',
    prompt: 'သီတာတွင် ခဲတံ ၁၂ ချောင်း ရှိသည်။ သူငယ်ချင်း ၃ ယောက်ကို အညီအမျှ ဝေပေးလျှင် တစ်ယောက်လျှင် ခဲတံ ဘယ်နှချောင်း ရမည်နည်း။',
    explanation: 'ခဲတံ ၁၂ ချောင်းကို ၃ စု အညီအမျှ ခွဲလျှင် တစ်စုလျှင် ၄ ချောင်း ရသည်။',
    options: ['၃ ချောင်း', '၄ ချောင်း', '၆ ချောင်း', '၉ ချောင်း'],
    correct: 1,
  },
  {
    id: '4ef77998-e727-4626-8cdc-5b7d483c5792',
    prompt: 'ခြင်းတောင်းတစ်လုံးတွင် သရက်သီး ၇ လုံး ရှိသည်။ ၅ လုံး ထပ်ထည့်ပြီး ၄ လုံး ယူလိုက်လျှင် ဘယ်နှလုံး ကျန်မည်နည်း။',
    explanation: 'အရင်ဆုံး ၇ နှင့် ၅ ကို ပေါင်း၍ ၁၂ ရသည်။ ၁၂ ထဲမှ ၄ ကို နုတ်လျှင် ၈ လုံး ကျန်သည်။',
    options: ['၂ လုံး', '၆ လုံး', '၈ လုံး', '၁၂ လုံး'],
    correct: 2,
  },
  {
    id: '4ef77998-e727-4626-8cdc-5b7d483c5793',
    prompt: 'စာကြည့်တိုက်တွင် စင် ၄ စင် ရှိသည်။ စင်တစ်စင်လျှင် စာအုပ် ၆ အုပ်စီ ရှိလျှင် စုစုပေါင်း ဘယ်နှအုပ် ရှိသနည်း။',
    explanation: 'စင် ၄ စင်တွင် တစ်စင်လျှင် ၆ အုပ်စီ ဖြစ်သဖြင့် ၄ နှင့် ၆ ကို မြှောက်လျှင် ၂၄ အုပ် ရသည်။',
    options: ['၁၀ အုပ်', '၁၈ အုပ်', '၂၀ အုပ်', '၂၄ အုပ်'],
    correct: 3,
  },
];

async function seed() {
  await seedRoles(db);
  const name = 'သင်္ချာ';
  const subject = await db.subject.upsert({
    where: { name },
    update: { schoolGrade: 'G10', curriculumSubject: 'MATHEMATICS', applicability: 'COMMON' },
    create: { name, schoolGrade: 'G10', curriculumSubject: 'MATHEMATICS', applicability: 'COMMON' },
  });
  const topicName = 'အခြေခံ တွက်ချက်မှု';
  const topic = await db.topic.upsert({
    where: { subjectId_name: { subjectId: subject.id, name: topicName } },
    create: { name: topicName, subjectId: subject.id, chapterNumber: 1 }, update: { chapterNumber: 1 },
  });
  for (const sample of samples) {
    await db.$transaction(async (tx) => {
      if (await tx.question.findUnique({ where: { id: sample.id }, select: { id: true } })) return;
      await tx.question.create({ data: { id: sample.id, topicId: topic.id } });
      const time = new Date();
      const revision = await tx.questionRevision.create({
        data: {
          questionId: sample.id, topicId: topic.id, number: 1, status: 'PUBLISHED', publishedAt: time, approvedAt: time,
          prompt: sample.prompt, explanation: sample.explanation,
          options: { create: sample.options.map((text, position) => ({ text, position, isCorrect: position === sample.correct })) },
        },
      });
      await tx.question.update({
        where: { id: sample.id }, data: { headRevisionId: revision.id, publishedRevisionId: revision.id },
      });
    });
  }
  console.log('Admin roles and 3 sample questions are ready.');
}

seed().catch((error: unknown) => {
  console.error('Seed failed:', error instanceof Error ? error.name : 'Unknown error');
  process.exitCode = 1;
}).finally(() => db.$disconnect());
