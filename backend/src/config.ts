import { z } from 'zod';

export const ENV = Symbol('ENV');
export const firebaseUid = z.string().min(1).max(128);
const origin = z.url().refine((value) => {
  const url = new URL(value);
  return url.origin === value && (url.protocol === 'https:' ||
    (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)));
}, 'Use an HTTPS origin or a loopback HTTP origin, without a trailing slash');

const databaseUrl = z.url().refine((value) => {
  const url = new URL(value);
  return ['postgres:', 'postgresql:'].includes(url.protocol) && url.searchParams.get('schema') === 'quiz';
}, 'Use PostgreSQL with schema=quiz');
const schema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: databaseUrl,
  DIRECT_URL: databaseUrl,
  FIREBASE_PROJECT_ID: z.string().trim().regex(/^[a-z0-9][a-z0-9-]*[a-z0-9]$/),
  FIREBASE_API_KEY: z.string().trim().regex(/^[a-zA-Z0-9_-]{20,}$/),
  CORS_ORIGINS: z.string().default('').transform((value) => value.split(',').map((item) => item.trim()).filter(Boolean))
    .pipe(z.array(origin)),
  ENABLE_SWAGGER: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  GITHUB_IMPORT_TOKEN: z.string().trim().min(1).optional(),
  MEMBERSHIP_POLICY_ENABLED: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  SUPABASE_STORAGE_URL: z.url().refine((value) => {
    const url = new URL(value);
    return url.protocol === 'https:' && url.origin === value;
  }).optional(),
  SUPABASE_STORAGE_KEY: z.string().min(20).optional(),
  PAYMENT_EVIDENCE_MAX_BYTES: z.coerce.number().int().min(1024).max(5242880).default(5242880),
  PAYMENT_EVIDENCE_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(90),
  CURRICULUM_REQUIRED: z.enum(['true', 'false']).default('true').transform((value) => value === 'true'),
  DAILY_EXAM_IN_PROCESS_SCHEDULER: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) =>
      value !== undefined ? value === 'true' : process.env.NODE_ENV !== 'test' && !process.env.VITEST,
    ),
  DAILY_EXAM_SCHEDULER_SECRET: z.string().trim().min(16).optional(),
});
export type Environment = z.infer<typeof schema>;

export function loadEnvironment(): Environment {
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error('Invalid environment variables: ' + fields);
  }
  return result.data;
}
