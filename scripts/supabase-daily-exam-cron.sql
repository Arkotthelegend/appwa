-- Optional Supabase pg_cron + pg_net provisioning script for Daily Exam scheduling.
-- Prerequisites:
--   1. Enable pg_cron and pg_net extensions in Supabase Dashboard -> Database -> Extensions.
--   2. Store your API origin and DAILY_EXAM_SCHEDULER_SECRET in Supabase Vault:
--        SELECT vault.create_secret('https://your-api.onrender.com', 'reed_api_url');
--        SELECT vault.create_secret('<DAILY_EXAM_SCHEDULER_SECRET>', 'reed_daily_exam_scheduler_secret');
--   3. Execute this script as a database administrator in Supabase SQL Editor.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Remove earlier jobs with the same names if re-applying.
SELECT cron.unschedule('reed-daily-exam-prewarm')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'reed-daily-exam-prewarm');

SELECT cron.unschedule('reed-daily-exam-finalize')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'reed-daily-exam-finalize');

SELECT cron.unschedule('reed-daily-exam-midnight')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'reed-daily-exam-midnight');

-- 11:10 UTC = 17:40 Asia/Yangon: prepare and freeze daily papers before 18:00 opening
SELECT cron.schedule(
  'reed-daily-exam-prewarm',
  '10 11 * * *',
  $$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'reed_api_url') || '/v1/internal/daily-exam/tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'reed_daily_exam_scheduler_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

-- 11:40 UTC = 18:10 Asia/Yangon: finalize entries and prepare tomorrow's papers
SELECT cron.schedule(
  'reed-daily-exam-finalize',
  '40 11 * * *',
  $$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'reed_api_url') || '/v1/internal/daily-exam/tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'reed_daily_exam_scheduler_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

-- 17:35 UTC = 00:05 Asia/Yangon: daily midnight recovery sweep
SELECT cron.schedule(
  'reed-daily-exam-midnight',
  '35 17 * * *',
  $$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'reed_api_url') || '/v1/internal/daily-exam/tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'reed_daily_exam_scheduler_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
