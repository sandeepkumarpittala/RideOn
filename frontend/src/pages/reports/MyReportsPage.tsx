import {
  useEffect,
  useState,
} from 'react';

import { Link } from 'react-router-dom';

import {
  ArrowLeft,
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  LockKeyhole,
} from 'lucide-react';

import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';

import { useAuth } from '../../hooks/useAuth';

import {
  getMyReports,
} from '../../services/report.service';

import {
  REPORT_CATEGORY_LABELS,
  REPORT_STATUS_LABELS,
} from '../../types/report.types';

import type {
  ReportHistory,
  ReportStatus,
} from '../../types/report.types';

import {
  getApiErrorMessage,
} from '../../utils/apiError';

const statusClasses: Record<ReportStatus, string> = {
  pending: 'bg-amber-100 text-amber-800',
  under_review: 'bg-blue-100 text-blue-800',
  resolved: 'bg-green-100 text-green-800',
  dismissed: 'bg-slate-100 text-slate-700',
};

function ReportsSession({
  token,
}: {
  token: string;
}) {
  const [data, setData] =
    useState<ReportHistory | null>(null);

  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    getMyReports(
      token,
      {
        page,
        limit: 10,
      },
      controller.signal,
    )
      .then((response) => {
        if (controller.signal.aborted) return;

        setData(response.data);
        setError('');
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;

        setData(null);
        setError(getApiErrorMessage(err));
        setLoading(false);
      });

    return () => controller.abort();
  }, [token, page, attempt]);

  function refresh() {
    setLoading(true);
    setError('');
    setAttempt((value) => value + 1);
  }

  function changePage(nextPage: number) {
    setLoading(true);
    setError('');
    setPage(nextPage);
  }

  return (
    <section className="min-h-screen bg-background py-8 sm:py-12">
      <div className="mx-auto max-w-4xl space-y-6 px-4 sm:px-6">

        <Link
          to="/profile"
          className="inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to profile
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-heading">
              My Safety Reports
            </h1>

            <p className="mt-2 text-muted">
              Track the status of your submitted reports.
            </p>
          </div>

          <Button
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={refresh}
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        </div>

        <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <LockKeyhole className="h-5 w-5 shrink-0 text-primary" />

          <p className="text-sm leading-relaxed text-muted">
            This is your private report history.
            Reports are intended for authorized
            administrative review.
          </p>
        </div>

        {error && (
          <Alert variant="error">
            {error}
          </Alert>
        )}

        {loading && (
          <p role="status" className="py-8 text-center text-muted">
            Loading safety reports...
          </p>
        )}

        {!loading && data && (
          <>
            {data.reports.length === 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
                <ShieldCheck className="mx-auto mb-3 h-12 w-12 text-primary" />

                <h2 className="font-semibold text-heading">
                  No safety reports
                </h2>

                <p className="mt-2 text-sm text-muted">
                  Reports submitted through your
                  booking pages will appear here.
                </p>
              </div>
            )}

            {data.reports.map((report) => (
              <article
                key={report.id}
                className="space-y-4 rounded-xl border border-slate-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-5 w-5 text-red-600" />

                    <h2 className="font-semibold text-heading">
                      {REPORT_CATEGORY_LABELS[report.category]}
                    </h2>
                  </div>

                  <span className={`rounded-full px-3 py-1 text-xs font-medium ${statusClasses[report.status]}`}>
                    {REPORT_STATUS_LABELS[report.status]}
                  </span>
                </div>

                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
                  {report.description}
                </p>

                <div className="space-y-1 border-t border-slate-100 pt-3 text-xs text-muted">
                  <p className="break-all">
                    Report ID: {report.id}
                  </p>

                  <p className="break-all">
                    Booking ID: {report.bookingId}
                  </p>

                  <p>
                    Submitted:{' '}
                    {new Date(
                      report.createdAt,
                    ).toLocaleString('en-IN')}
                  </p>

                  <p>
                    Last updated:{' '}
                    {new Date(
                      report.updatedAt,
                    ).toLocaleString('en-IN')}
                  </p>
                </div>
              </article>
            ))}

            <div className="flex items-center justify-between gap-3">
              <Button
                type="button"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => changePage(page - 1)}
              >
                Previous
              </Button>

              <span className="text-sm text-muted">
                Page {page} of{' '}
                {Math.max(1, data.pagination.totalPages)}
              </span>

              <Button
                type="button"
                variant="secondary"
                disabled={!data.pagination.hasMore}
                onClick={() => changePage(page + 1)}
              >
                Next
              </Button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export default function MyReportsPage() {
  const { user, token } = useAuth();

  if (!user || !token) return null;

  return (
    <ReportsSession
      key={user.id}
      token={token}
    />
  );
}
