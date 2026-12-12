import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { GrammarGroup, Prisma, PrismaClient } from '@prisma/client';

type AssetCatalog = {
  topics: Array<{
    id: string;
    group: 'standard' | 'past_exam';
    title: string;
    rule?: string | null;
    noteBlocks?: Array<{ type: string; text: string }>;
    items: Array<{ q: string; a: string }>;
  }>;
};

function fileArg(argv: string[]) {
  const index = argv.indexOf('--file');
  if (index >= 0 && argv[index + 1]) return resolve(argv[index + 1]!);
  return resolve(process.cwd(), '../android-app/app/src/main/assets/grammar_notes.json');
}

async function seedGrammarNotes() {
  const path = fileArg(process.argv.slice(2));
  const catalog = JSON.parse(readFileSync(path, 'utf8')) as AssetCatalog;
  const db = new PrismaClient();
  let topicsUpserted = 0;
  let itemsCreated = 0;
  let itemsSkipped = 0;

  try {
    for (let index = 0; index < catalog.topics.length; index++) {
      const entry = catalog.topics[index]!;
      const group = entry.group === 'past_exam' ? GrammarGroup.PAST_EXAM : GrammarGroup.STANDARD;
      const noteBlocks = (entry.noteBlocks ?? []) as Prisma.InputJsonValue;

      const topic = await db.grammarTopic.upsert({
        where: { slug: entry.id },
        create: {
          slug: entry.id,
          group,
          title: entry.title.trim(),
          rule: entry.rule?.trim() || null,
          noteBlocks,
          status: 'PUBLISHED',
          sortOrder: index,
        },
        update: {
          group,
          title: entry.title.trim(),
          rule: entry.rule?.trim() || null,
          noteBlocks,
          sortOrder: index,
        },
      });
      topicsUpserted++;

      const existing = await db.grammarItem.findMany({
        where: { topicId: topic.id },
        select: { prompt: true, answer: true, position: true },
        orderBy: { position: 'asc' },
      });
      const seen = new Set(existing.map((row) => `${row.prompt}\u0000${row.answer}`));
      let nextPosition = existing.reduce((max, row) => Math.max(max, row.position), -1) + 1;

      const missing: Array<{ topicId: string; position: number; prompt: string; answer: string }> = [];
      for (const item of entry.items) {
        const prompt = item.q.trim();
        const answer = item.a.trim();
        if (!prompt || !answer) continue;
        const key = `${prompt}\u0000${answer}`;
        if (seen.has(key)) {
          itemsSkipped++;
          continue;
        }
        seen.add(key);
        missing.push({ topicId: topic.id, position: nextPosition++, prompt, answer });
      }

      if (missing.length > 0) {
        await db.grammarItem.createMany({ data: missing });
        itemsCreated += missing.length;
      }
    }

    console.log(JSON.stringify({ file: path, topicsUpserted, itemsCreated, itemsSkipped }));
  } finally {
    await db.$disconnect();
  }
}

void seedGrammarNotes().catch((error) => {
  console.error(error);
  process.exit(1);
});
