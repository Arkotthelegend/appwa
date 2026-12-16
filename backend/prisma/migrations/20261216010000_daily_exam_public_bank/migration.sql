-- Daily papers use the public bank. Only manual competitions use ranked-only questions.
CREATE OR REPLACE FUNCTION "check_item_bank"() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM "PracticeSession" s
    JOIN "QuestionRevision" r ON r.id = NEW."revisionId"
    JOIN "Question" q ON q.id = r."questionId"
    WHERE s.id = NEW."sessionId"
      AND q."rankedOnly" = (s."competitionEventId" IS NOT NULL)
      AND NOT (s."competitionEventId" IS NOT NULL AND s."dailyExamPaperId" IS NOT NULL)
      AND (
        s."competitionEventId" IS NULL
        OR EXISTS (
          SELECT 1 FROM "CompetitionQuestion" c
          WHERE c."eventId" = s."competitionEventId"
            AND c."revisionId" = NEW."revisionId"
            AND c.position = NEW.position
        )
      )
      AND (
        s."dailyExamPaperId" IS NULL
        OR EXISTS (
          SELECT 1 FROM "DailyExamPaperItem" d
          WHERE d."paperId" = s."dailyExamPaperId"
            AND d."revisionId" = NEW."revisionId"
            AND d.position = NEW.position
        )
      )
  ) THEN
    RAISE EXCEPTION 'Question is outside the session bank or fixed set';
  END IF;
  RETURN NEW;
END;
$$;
