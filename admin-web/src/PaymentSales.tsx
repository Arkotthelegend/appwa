import { useEffect, useState } from 'react';
import { api, query } from './api';
import type { QueueLocation } from './adminLocation';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';

export const salesCopy = {
  en: {
    title: 'Sales overview', monthSummary: 'Sales this month', sales: 'Verified sales', purchases: 'Purchases',
    buyers: 'Unique buyers', month: 'This month', previous: 'Last month', all: 'All time', custom: 'Custom range',
    start: 'Start date', end: 'End date', apply: 'Apply dates',
    loading: 'Loading sales…', failure: 'Sales could not be loaded.', retry: 'Retry',
    basis: 'Verified KPay transfers by transfer date in Myanmar time.', trend: 'Sales over time',
    plans: 'Sales by plan', plan: 'Plan', buyersColumn: 'Buyer', date: 'Transfer date', unknownBuyer: 'Learner',
    empty: 'No verified purchases in this period.', undated: 'Undated', fromHistory: 'Purchases without a verified transfer date',
    allPurchases: 'All purchases', earlier: 'Previous page', later: 'Next page', open: 'Open review',
  },
  my: {
    title: 'အရောင်းခြုံငုံသုံးသပ်ချက်', monthSummary: 'ယခုလ အရောင်း', sales: 'အတည်ပြုပြီး အရောင်းငွေ', purchases: 'အဝယ်အကြိမ်ရေ',
    buyers: 'ဝယ်သူဦးရေ', month: 'ယခုလ', previous: 'ပြီးခဲ့သည့်လ', all: 'ကာလအားလုံး', custom: 'ရက်စွဲရွေးရန်',
    start: 'အစရက်စွဲ', end: 'အဆုံးရက်စွဲ', apply: 'ရက်စွဲသတ်မှတ်ရန်',
    loading: 'အရောင်းစာရင်း ရယူနေသည်…', failure: 'အရောင်းစာရင်း ရယူ၍ မရပါ။', retry: 'ပြန်စမ်းရန်',
    basis: 'အတည်ပြုပြီးသော KPay ငွေလွှဲများကို မြန်မာစံတော်ချိန်ဖြင့် ငွေလွှဲရက်အလိုက် တွက်ချက်ထားပါသည်။',
    trend: 'ကာလအလိုက် အရောင်း', plans: 'အစီအစဉ်အလိုက် အရောင်း', plan: 'အစီအစဉ်', buyersColumn: 'ဝယ်သူ',
    date: 'ငွေလွှဲရက်', unknownBuyer: 'သင်ယူသူ', empty: 'ဤကာလအတွင်း အတည်ပြုပြီးသော အဝယ်များ မရှိပါ။',
    undated: 'ရက်စွဲမရှိ', fromHistory: 'အတည်ပြုထားသော ငွေလွှဲရက် မရှိသည့် အဝယ်များ', allPurchases: 'အဝယ်အားလုံး',
    earlier: 'ရှေ့စာမျက်နှာ', later: 'နောက်စာမျက်နှာ', open: 'စစ်ဆေးမှု ဖွင့်ရန်',
  },
};

export type SalesTotals = { salesMmk: number; purchases: number; buyers: number; undated: number };
type SalesReport = SalesTotals & {
  granularity: 'day' | 'month';
  trend: { date: string; salesMmk: number }[];
  plans: { id: string; name: string; salesMmk: number; purchases: number }[];
  items: { id: string; plan: string; displayName: string | null; email: string | null; salesMmk: number; date: string | null }[];
  next: number | null;
};

export function SalesTotalsList({ totals }: { totals: SalesTotals }) {
  const { lang } = useI18n();
  const copy = salesCopy[lang];
  const number = new Intl.NumberFormat(lang);
  return <dl className="overview-totals sales-totals">
    <div><dt>{copy.sales}</dt><dd>{number.format(totals.salesMmk)} <small>MMK</small></dd></div>
    <div><dt>{copy.purchases}</dt><dd>{number.format(totals.purchases)}</dd></div>
    <div><dt>{copy.buyers}</dt><dd>{number.format(totals.buyers)}</dd></div>
  </dl>;
}

export function PaymentSales({ search, updateSearch }: QueueLocation) {
  const { lang } = useI18n();
  const copy = salesCopy[lang];
  const number = new Intl.NumberFormat(lang);
  const dateFormat = new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeZone: 'UTC' });
  const period = search.get('period') ?? 'month';
  const from = period === 'custom' ? search.get('from') ?? '' : '';
  const to = period === 'custom' ? search.get('to') ?? '' : '';
  const productId = search.get('salesPlan') ?? '';
  const offset = Number(search.get('salesOffset') ?? 0);
  const [custom, setCustom] = useState(period === 'custom');
  useEffect(() => setCustom(period === 'custom'), [period]);
  const [retry, setRetry] = useState(0);
  const periodKey = query('/admin/payment-sales', { period, from, to });
  const path = query('/admin/payment-sales', { period, from, to, productId, offset: String(offset) });
  const [response, setResponse] = useState<{ path: string; periodKey: string; report: SalesReport }>();
  const [failedPath, setFailedPath] = useState<string>();
  useEffect(() => {
    const controller = new AbortController();
    void api<SalesReport>(path, { signal: controller.signal })
      .then(report => { if (!controller.signal.aborted) { setResponse({ path, periodKey, report }); setFailedPath(undefined); } })
      .catch(() => { if (!controller.signal.aborted) setFailedPath(path); });
    return () => controller.abort();
  }, [path, periodKey, retry]);
  const report = response?.periodKey === periodKey ? response.report : undefined;
  const purchases = response?.path === path ? report : undefined;
  const failed = failedPath === path;
  const retryButton = <div role="alert"><p className="error">{copy.failure}</p>
    <Button variant="outline" onClick={() => { setFailedPath(undefined); setRetry(value => value + 1); }}>{copy.retry}</Button>
  </div>;
  const peak = report?.trend.reduce((max, point) => Math.max(max, point.salesMmk), 1) ?? 1;
  const axis = new Intl.DateTimeFormat(lang, {
    month: 'short', ...(report?.granularity === 'day' ? { day: 'numeric' } : { year: '2-digit' }), timeZone: 'UTC',
  });
  const selectedPlan = report?.plans.find(plan => plan.id === productId);
  const showPurchases = (id?: string) => {
    updateSearch({ salesPlan: id, salesOffset: undefined });
    document.getElementById('sales-purchases')?.focus();
  };

  return <div className="stack">
    <section className="register stack" aria-labelledby="sales-heading">
      <h2 id="sales-heading">{copy.title}</h2>
      <p className="muted">{copy.basis}</p>
      <div className="desk-tabs" role="group" aria-label={copy.date}>
        {(['month', 'previous', 'all', 'custom'] as const).map(option =>
          <button key={option} type="button" aria-pressed={custom ? option === 'custom' : period === option}
            onClick={() => {
              setCustom(option === 'custom');
              if (option !== 'custom') updateSearch({ period: option, from: undefined, to: undefined, salesPlan: undefined, salesOffset: undefined });
            }}>{copy[option]}</button>)}
      </div>
      {custom && <form key={from + to} className="sales-dates" onSubmit={event => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        updateSearch({ period: 'custom', from: String(fields.get('from')), to: String(fields.get('to')), salesPlan: undefined, salesOffset: undefined });
      }}>
        <label>{copy.start}<input type="date" name="from" defaultValue={from} required onChange={event => {
          const end = event.currentTarget.form?.elements.namedItem('to') as HTMLInputElement;
          end.min = event.currentTarget.value;
        }} /></label>
        <label>{copy.end}<input type="date" name="to" defaultValue={to} min={from || undefined} required /></label>
        <Button type="submit">{copy.apply}</Button>
      </form>}
      {report ? <>
        <SalesTotalsList totals={report} />
        {report.undated > 0 && <p className="muted">{copy.fromHistory} ({number.format(report.undated)})</p>}
        <div><Button variant="outline" onClick={() => showPurchases()}>{copy.allPurchases}</Button></div>
      </> : failed ? retryButton : <p role="status">{copy.loading}</p>}
    </section>
    {report && <div className="sales-analysis">
      <section className="register stack" aria-labelledby="sales-trend">
        <h3 id="sales-trend">{copy.trend} <small>(MMK)</small></h3>
        {report.trend.length ? <div className="sales-trend-scroll" tabIndex={0} aria-labelledby="sales-trend">
          <ul className="sales-trend-list">{report.trend.map(point => {
            const label = axis.format(new Date(point.date + 'T00:00:00Z'));
            return <li key={point.date}>
              <div className="sales-trend-plot"><span>{number.format(point.salesMmk)}</span>
                <div aria-hidden="true" className="sales-trend-bar" style={{ height: (100 * point.salesMmk / peak) + '%' }} />
              </div><span>{label}</span>
            </li>;
          })}</ul>
        </div> : <p className="muted">{report.undated ? copy.undated : copy.empty}</p>}
      </section>
      <section className="register stack" aria-labelledby="sales-plans">
        <h3 id="sales-plans">{copy.plans}</h3>
        {report.plans.length ? <div className="sales-table-scroll"><table className="sales-table">
          <thead><tr><th scope="col">{copy.plan}</th><th scope="col">{copy.purchases}</th><th scope="col">MMK</th></tr></thead>
          <tbody>{report.plans.map(plan => <tr key={plan.id}>
            <th scope="row"><Button variant="subtle" size="sm" onClick={() => showPurchases(plan.id)}>{plan.name}</Button></th>
            <td>{number.format(plan.purchases)}</td><td>{number.format(plan.salesMmk)}</td>
          </tr>)}</tbody>
        </table></div> : <p className="muted">{copy.empty}</p>}
      </section>
    </div>}
    <section className="register stack" aria-labelledby="sales-purchases">
      <h3 id="sales-purchases" tabIndex={-1}>{selectedPlan ? copy.purchases + ' · ' + selectedPlan.name : copy.allPurchases}</h3>
      {report && !purchases && (failed ? retryButton : <p role="status">{copy.loading}</p>)}
      {purchases && (purchases.items.length ? <div className="sales-table-scroll"><table className="sales-table sales-purchase-table" role="table">
        <thead role="rowgroup"><tr role="row"><th scope="col">{copy.date}</th><th scope="col">{copy.buyersColumn}</th><th scope="col">{copy.plan}</th>
          <th scope="col">MMK</th><th scope="col"><span className="sr-only">{copy.open}</span></th></tr></thead>
        <tbody role="rowgroup">{purchases.items.map(item => <tr key={item.id} role="row">
          <td role="cell">{item.date ? dateFormat.format(new Date(item.date + 'T00:00:00Z')) : copy.undated}</td>
          <td role="cell">{item.displayName || item.email || copy.unknownBuyer}</td><td role="cell">{item.plan}</td>
          <td role="cell">{number.format(item.salesMmk)} <small className="sales-mobile-unit" aria-hidden="true">MMK</small></td>
          <td role="cell"><Button variant="outline" size="sm" onClick={() => updateSearch({ record: item.id })}>{copy.open}</Button></td>
        </tr>)}</tbody>
      </table></div> : <p className="muted">{copy.empty}</p>)}
      {purchases && (offset > 0 || purchases.next !== null) && <div className="actions">
        <Button variant="outline" disabled={!offset} onClick={() => updateSearch({ salesOffset: String(Math.max(0, offset - 20)) })}>{copy.earlier}</Button>
        <Button variant="outline" disabled={purchases.next === null}
          onClick={() => updateSearch({ salesOffset: String(purchases.next) })}>{copy.later}</Button>
      </div>}
    </section>
  </div>;
}
