ALTER TABLE "Topic" ADD COLUMN "chapterNumber" INTEGER CHECK ("chapterNumber" BETWEEN 1 AND 999);

-- Imported subsections share the chapter recorded in the import receipt.
WITH imported AS (
  SELECT "topicId", min(CASE WHEN chapter ~ '^[1-9][0-9]{0,2}$' THEN chapter::integer END) AS chapter
  FROM "QuestionImport"
  GROUP BY "topicId"
  HAVING count(DISTINCT chapter) = 1 AND bool_and(chapter ~ '^[1-9][0-9]{0,2}$')
)
UPDATE "Topic" t SET "chapterNumber" = i.chapter FROM imported i WHERE t.id = i."topicId";

-- Recognize explicitly numbered catalog labels. Leave ambiguous titles for staff review.
UPDATE "Topic"
SET "chapterNumber" = (regexp_match(translate(name, '၀၁၂၃၄၅၆၇၈၉', '0123456789'),
  '^\s*(?:chapter|အခန်း)\s*([1-9][0-9]{0,2})(?:$|[^0-9])', 'i'))[1]::integer
WHERE "chapterNumber" IS NULL;

UPDATE "Topic" t SET "chapterNumber" = 1
FROM "Subject" s
WHERE s.id = t."subjectId" AND s."schoolGrade" = 'G10' AND s."curriculumSubject" = 'MATHEMATICS'
  AND t.name = 'အခြေခံ တွက်ချက်မှု' AND t."chapterNumber" IS NULL;
