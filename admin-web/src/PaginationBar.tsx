import { useEffect, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, RefreshCw } from 'lucide-react';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';

export const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

/** Computes 1-indexed page numbers with `'ellipsis'` gaps for long ranges. */
export function visiblePages(currentPage: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 1) return [1];
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);

  const clamped = Math.min(Math.max(1, currentPage), totalPages);
  const start = clamped <= 3 ? 2 : clamped >= totalPages - 2 ? totalPages - 4 : clamped - 1;
  const end = clamped <= 3 ? 4 : clamped >= totalPages - 2 ? totalPages - 1 : clamped + 1;

  const pages: Array<number | 'ellipsis'> = [1];
  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < totalPages - 1) pages.push('ellipsis');
  pages.push(totalPages);
  return pages;
}

export function PaginationBar({
  page,
  pageSize,
  total,
  totalPages,
  itemCount,
  busy = false,
  compact = false,
  onPageChange,
  onPageSizeChange,
  onRefresh,
}: {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  itemCount: number;
  busy?: boolean;
  compact?: boolean;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
  onRefresh?: () => void;
}) {
  const { t, lang } = useI18n();
  const [jumpInput, setJumpInput] = useState(String(page));

  useEffect(() => {
    setJumpInput(String(page));
  }, [page]);

  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotalPages);
  const from = total === 0 || itemCount === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const to = total === 0 || itemCount === 0 ? 0 : Math.min(total, from + itemCount - 1);
  const number = new Intl.NumberFormat(lang === 'my' ? 'my-MM' : 'en-US');
  const pages = visiblePages(safePage, safeTotalPages);

  function submitJump(event: FormEvent) {
    event.preventDefault();
    const parsed = Number.parseInt(jumpInput.trim(), 10);
    if (!Number.isFinite(parsed)) return;
    const target = Math.min(safeTotalPages, Math.max(1, parsed));
    setJumpInput(String(target));
    if (target !== safePage) onPageChange(target);
  }

  return (
    <nav className="pagination-bar" aria-label={t('paginationLabel')}>
      <div className="pagination-meta">
        <span className="pagination-summary">
          {total === 0
            ? t('noRecords')
            : t('showingRange', {
              from: number.format(from),
              to: number.format(to),
              total: number.format(total),
            })}
          {total > 0 && (
            <span className="pagination-page-of muted">
              {' · '}
              {t('pageOf', { page: number.format(safePage), totalPages: number.format(safeTotalPages) })}
            </span>
          )}
        </span>
        <div className="pagination-meta-actions">
          <label className="pagination-page-size">
            <span>{t('perPage')}</span>
            <select
              aria-label={t('perPage')}
              disabled={busy}
              value={String(pageSize)}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>{number.format(size)}</option>
              ))}
            </select>
          </label>
          {onRefresh && (
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={onRefresh}
              aria-label={t('refreshDashboard')}
            >
              <RefreshCw className={`w-3.5 h-3.5${busy ? ' animate-spin' : ''}`} aria-hidden="true" />
              {t('refreshDashboard')}
            </Button>
          )}
        </div>
      </div>

      {!compact && safeTotalPages > 1 && (
        <div className="pagination-controls">
          <div className="pagination-pages">
            <Button
              variant="outline"
              size="sm"
              disabled={busy || safePage <= 1}
              onClick={() => onPageChange(1)}
              aria-label={t('firstPage')}
              title={t('firstPage')}
            >
              <ChevronsLeft className="w-4 h-4" aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={busy || safePage <= 1}
              onClick={() => onPageChange(safePage - 1)}
              aria-label={t('prevPage')}
              title={t('prevPage')}
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </Button>

            {pages.map((entry, idx) =>
              entry === 'ellipsis' ? (
                <span key={`ellipsis-${idx}`} className="pagination-ellipsis muted" aria-hidden="true">…</span>
              ) : (
                <Button
                  key={entry}
                  variant={entry === safePage ? 'default' : 'outline'}
                  size="sm"
                  disabled={busy}
                  aria-current={entry === safePage ? 'page' : undefined}
                  onClick={() => { if (entry !== safePage) onPageChange(entry); }}
                >
                  {number.format(entry)}
                </Button>
              ),
            )}

            <Button
              variant="outline"
              size="sm"
              disabled={busy || safePage >= safeTotalPages}
              onClick={() => onPageChange(safePage + 1)}
              aria-label={t('nextPage')}
              title={t('nextPage')}
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={busy || safePage >= safeTotalPages}
              onClick={() => onPageChange(safeTotalPages)}
              aria-label={t('lastPage')}
              title={t('lastPage')}
            >
              <ChevronsRight className="w-4 h-4" aria-hidden="true" />
            </Button>
          </div>

          {safeTotalPages > 5 && (
            <form className="pagination-jump" onSubmit={submitJump}>
              <label>
                <span>{t('jumpToPage')}</span>
                <input
                  type="number"
                  min={1}
                  max={safeTotalPages}
                  value={jumpInput}
                  disabled={busy}
                  onChange={(event) => setJumpInput(event.target.value)}
                />
              </label>
              <Button type="submit" variant="outline" size="sm" disabled={busy}>
                {t('goToPage')}
              </Button>
            </form>
          )}
        </div>
      )}
    </nav>
  );
}
