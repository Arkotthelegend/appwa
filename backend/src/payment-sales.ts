import { Prisma } from '@prisma/client';
import type { z } from 'zod';
import type { salesQuery } from './payment-contracts';

type Totals = { salesMmk: number; purchases: number; buyers: number; undated: number };
type Report = Totals & {
  granularity: 'day' | 'month';
  trend: { date: string; salesMmk: number }[];
  plans: { id: string; name: string; salesMmk: number; purchases: number }[];
  items: { id: string; plan: string; displayName: string | null; email: string | null; salesMmk: number; date: string | null }[];
  next: number | null;
};

export async function paymentSales(db: Prisma.TransactionClient, query: z.infer<typeof salesQuery>) {
  const { period, from, to, productId, offset, summary } = query;
  const pageSize = 20;
  const month = Prisma.sql`date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Yangon')::date`;
  const start = period === 'custom' ? Prisma.sql`${from}::date`
    : period === 'previous' ? Prisma.sql`(${month} - interval '1 month')::date` : month;
  const end = period === 'custom' ? Prisma.sql`(${to}::date + 1)`
    : period === 'previous' ? month : Prisma.sql`(${month} + interval '1 month')::date`;
  const dated = period === 'all' ? Prisma.empty : Prisma.sql`WHERE paid_on >= ${start} AND paid_on < ${end}`;
  const granularity = period === 'all' || (from && to && Date.parse(to) - Date.parse(from) > 89 * 86_400_000)
    ? 'month' : 'day';
  const purchases = Prisma.sql`
    SELECT p.id, p."userId" AS buyer, p."productId" AS product,
      COALESCE(p."productSnapshot"->>'name', product.name) AS plan,
      COALESCE(a."verifiedAmountMmk", p."amountExpectedMmk") AS amount,
      CASE WHEN pg_input_is_valid(a.received_at, 'timestamp with time zone')
        THEN ((a.received_at::timestamptz) AT TIME ZONE 'Asia/Yangon')::date
      END AS paid_on,
      p."createdAt" AS created_at
    FROM "PaymentSubmission" p
    JOIN "PremiumProduct" product ON product.id = p."productId"
    LEFT JOIN LATERAL (
      SELECT e."verifiedAmountMmk", NULLIF(e.metadata->>'receivedAt', '') AS received_at
      FROM "PaymentReviewEvent" e
      WHERE e."submissionId" = p.id AND e."newStatus" = 'APPROVED' AND e.decision = 'approve'
      ORDER BY e."createdAt" DESC, e.id DESC
      LIMIT 1
    ) a ON true
    WHERE p.status = 'APPROVED'
  `;
  const totals = Prisma.sql`
    SELECT COALESCE(sum(amount), 0)::float8 AS "salesMmk", count(*)::int AS purchases,
      count(DISTINCT buyer)::int AS buyers, count(*) FILTER (WHERE paid_on IS NULL)::int AS undated
    FROM matched
  `;
  if (summary) {
    const [result] = await db.$queryRaw<Totals[]>`
      WITH purchases AS (${purchases}), matched AS (SELECT * FROM purchases ${dated})
      ${totals}
    `;
    return result!;
  }

  const [result] = await db.$queryRaw<Report[]>`
    WITH purchases AS (${purchases}), matched AS (SELECT * FROM purchases ${dated}),
      totals AS (${totals}),
      trend_totals AS (
        SELECT date_trunc(${granularity}::text, paid_on::timestamp)::date AS bucket,
          sum(amount)::float8 AS "salesMmk"
        FROM matched WHERE paid_on IS NOT NULL GROUP BY 1
      ),
      trend AS (
        SELECT series.bucket::date::text AS date, COALESCE(trend_totals."salesMmk", 0) AS "salesMmk"
        FROM (SELECT min(bucket) AS first, max(bucket) AS last FROM trend_totals) bounds
        CROSS JOIN LATERAL generate_series(bounds.first::timestamp, bounds.last::timestamp,
          ${granularity === 'day' ? '1 day' : '1 month'}::interval) AS series(bucket)
        LEFT JOIN trend_totals ON trend_totals.bucket = series.bucket::date
      ),
      plans AS (
        SELECT product AS id, (array_agg(plan ORDER BY paid_on DESC NULLS LAST, created_at DESC, id DESC))[1] AS name,
          sum(amount)::float8 AS "salesMmk", count(*)::int AS purchases
        FROM matched GROUP BY product
      ),
      listed AS (
        SELECT * FROM matched ${productId ? Prisma.sql`WHERE product = ${productId}::uuid` : Prisma.empty}
        ORDER BY paid_on DESC NULLS LAST, id DESC OFFSET ${offset} LIMIT ${pageSize + 1}
      ),
      items AS (
        SELECT listed.id, plan, u."displayName", u.email, amount AS "salesMmk", paid_on::text AS date
        FROM listed JOIN "AppUser" u ON u.id = listed.buyer
      )
    SELECT totals.*, ${granularity}::text AS granularity,
      COALESCE((SELECT jsonb_agg(trend ORDER BY date) FROM trend), '[]'::jsonb) AS trend,
      COALESCE((SELECT jsonb_agg(plans ORDER BY purchases DESC, "salesMmk" DESC, id) FROM plans), '[]'::jsonb) AS plans,
      COALESCE((SELECT jsonb_agg(items ORDER BY date DESC NULLS LAST, id DESC) FROM items), '[]'::jsonb) AS items
    FROM totals
  `;
  const report = result!;
  return { ...report, items: report.items.slice(0, pageSize), next: report.items.length > pageSize ? offset + pageSize : null };
}
