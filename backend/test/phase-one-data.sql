-- A pre-Phase 2 publication, attempt and report. Run only against a disposable Phase 1 test DB.
BEGIN;
SET LOCAL search_path TO "quiz";
INSERT INTO "AppUser" ("id") VALUES ('aa000000-0000-4000-8000-000000000001');
INSERT INTO "Subject" ("id","name") VALUES ('aa000000-0000-4000-8000-000000000002','အဆင့်တစ် သင်္ချာ');
INSERT INTO "Topic" ("id","subjectId","name") VALUES ('aa000000-0000-4000-8000-000000000003','aa000000-0000-4000-8000-000000000002','အခြေခံ');
INSERT INTO "Question" ("id","topicId") VALUES ('aa000000-0000-4000-8000-000000000004','aa000000-0000-4000-8000-000000000003');
INSERT INTO "QuestionRevision" ("id","questionId","number","status","prompt","explanation","authorId","updatedAt","publishedAt")
VALUES ('aa000000-0000-4000-8000-000000000005','aa000000-0000-4000-8000-000000000004',1,'PUBLISHED','၂ နှင့် ၂ ပေါင်းလျှင် ဘယ်နှခု ရသနည်း။','၄ ခု ရသည်။','aa000000-0000-4000-8000-000000000001',now(),now());
INSERT INTO "QuestionOption" ("id","revisionId","position","text","isCorrect")
VALUES ('aa000000-0000-4000-8000-000000000006','aa000000-0000-4000-8000-000000000005',0,'၄ ခု',true),
       ('aa000000-0000-4000-8000-000000000007','aa000000-0000-4000-8000-000000000005',1,'၃ ခု',false);
INSERT INTO "PracticeSession" ("id","userId","subjectId","completedAt")
VALUES ('aa000000-0000-4000-8000-000000000008','aa000000-0000-4000-8000-000000000001','aa000000-0000-4000-8000-000000000002',now());
INSERT INTO "PracticeItem" ("id","sessionId","revisionId","position")
VALUES ('aa000000-0000-4000-8000-000000000009','aa000000-0000-4000-8000-000000000008','aa000000-0000-4000-8000-000000000005',0);
INSERT INTO "Answer" ("itemId","revisionId","optionId","isCorrect")
VALUES ('aa000000-0000-4000-8000-000000000009','aa000000-0000-4000-8000-000000000005','aa000000-0000-4000-8000-000000000006',true);
INSERT INTO "Progression" ("userId","subjectId","answered","correct","updatedAt")
VALUES ('aa000000-0000-4000-8000-000000000001','aa000000-0000-4000-8000-000000000002',1,1,now());
INSERT INTO "QuestionReport" ("id","userId","revisionId","reason")
VALUES ('aa000000-0000-4000-8000-000000000010','aa000000-0000-4000-8000-000000000001','aa000000-0000-4000-8000-000000000005','စာလုံးပေါင်း စစ်ပေးပါ။');
COMMIT;
