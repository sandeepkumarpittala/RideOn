import {
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  ShieldAlert,
  ShieldCheck,
  LockKeyhole,
} from 'lucide-react';

import Button from '../ui/Button';
import Alert from '../ui/Alert';

import {
  getReportEligibility,
  submitReport,
} from '../../services/report.service';

import {
  REPORT_CATEGORY_LABELS,
  REPORT_STATUS_LABELS,
} from '../../types/report.types';

import type {
  ReportCategory,
  ReportEligibility,
  SafetyReport,
} from '../../types/report.types';

import {
  getApiErrorMessage,
} from '../../utils/apiError';

interface BookingReportPanelProps {
  bookingId: string;
  token: string;
}

export default function BookingReportPanel({
  bookingId,
  token,
}: BookingReportPanelProps) {
  const [eligibility, setEligibility] =
    useState<ReportEligibility | null>(null);

  const [savedReport, setSavedReport] =
    useState<SafetyReport | null>(null);

  const [category, setCategory] =
    useState<ReportCategory | ''>('');

  const [description, setDescription] =
    useState('');

  const [error, setError] = useState('');

  const [isSubmitting, setIsSubmitting] =
    useState(false);

  const [attempt, setAttempt] = useState(0);

  const [loadState, setLoadState] =
    useState<'loading' | 'ready' | 'error'>(
      'loading',
    );

  const submittingRef = useRef(false);

  const requestRef =
    useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    getReportEligibility(
      bookingId,
      token,
      controller.signal,
    )
      .then((response) => {
        if (controller.signal.aborted) return;

        setEligibility(response.data);
        setSavedReport(
          response.data.existingReport,
        );
        setLoadState('ready');
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;

        setError(getApiErrorMessage(err));
        setLoadState('error');
      });

    return () => controller.abort();
  }, [bookingId, token, attempt]);

  useEffect(() => {
    return () => {
      requestRef.current?.abort();
    };
  }, []);

  function retry() {
    setError('');
    setLoadState('loading');
    setAttempt((value) => value + 1);
  }

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (
      submittingRef.current ||
      !eligibility?.canReport ||
      savedReport
    ) {
      return;
    }

    if (!category) {
      setError('Please select a reporting reason.');
      return;
    }

    const trimmedDescription = description.trim();

    if (
      trimmedDescription.length < 10 ||
      trimmedDescription.length > 1000
    ) {
      setError(
        'Description must contain 10 to 1000 characters.',
      );
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setError('');

    const controller = new AbortController();
    requestRef.current = controller;

    try {
      const response = await submitReport(
        {
          bookingId,
          category,
          description: trimmedDescription,
        },
        token,
        controller.signal,
      );

      if (controller.signal.aborted) return;

      setSavedReport(response.data.report);
    } catch (err) {
      if (controller.signal.aborted) return;

      setError(getApiErrorMessage(err));
    } finally {
      submittingRef.current = false;

      if (!controller.signal.aborted) {
        setIsSubmitting(false);
      }
    }
  }

  return (
    <section className="space-y-4 rounded-xl border border-red-200 bg-red-50/50 p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <ShieldAlert className="h-5 w-5 text-red-600" />

        <h3 className="font-semibold text-heading">
          Safety reporting
        </h3>
      </div>

      {loadState === 'loading' && (
        <p role="status" className="text-sm text-muted">
          Checking report eligibility...
        </p>
      )}

      {error && (
        <Alert variant="error">
          {error}
        </Alert>
      )}

      {loadState === 'error' && (
        <Button
          type="button"
          variant="secondary"
          onClick={retry}
        >
          Try again
        </Button>
      )}

      {loadState === 'ready' && savedReport && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium text-green-700">
            <ShieldCheck className="h-5 w-5" />
            Report submitted successfully
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium text-heading">
                {REPORT_CATEGORY_LABELS[
                  savedReport.category
                ]}
              </p>

              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                {REPORT_STATUS_LABELS[
                  savedReport.status
                ]}
              </span>
            </div>

            <p className="mt-3 whitespace-pre-wrap break-words text-sm text-slate-700">
              {savedReport.description}
            </p>

            <p className="mt-3 text-xs text-muted">
              Submitted on{' '}
              {new Date(
                savedReport.createdAt,
              ).toLocaleDateString('en-IN')}
            </p>
          </div>

          <Button
            type="button"
            variant="secondary"
            onClick={retry}
          >
            Refresh report status
          </Button>
        </div>
      )}

      {loadState === 'ready' &&
        !savedReport &&
        eligibility &&
        !eligibility.canReport && (
          <p className="text-sm text-muted">
            {eligibility.reason ||
              'This booking cannot be reported.'}
          </p>
        )}

      {loadState === 'ready' &&
        !savedReport &&
        eligibility?.canReport && (
          <form
            onSubmit={handleSubmit}
            className="space-y-4"
          >
            {eligibility.reportedUser && (
              <p className="text-sm text-slate-700">
                Reporting:{' '}
                <strong>
                  {eligibility.reportedUser.name}
                </strong>
              </p>
            )}

            <label className="block space-y-2">
              <span className="text-sm font-medium text-heading">
                Reason for reporting
              </span>

              <select
                value={category}
                onChange={(event) =>
                  setCategory(
                    event.target.value as
                      ReportCategory | '',
                  )
                }
                disabled={isSubmitting}
                required
                className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              >
                <option value="">
                  Select a reason
                </option>

                {Object.entries(
                  REPORT_CATEGORY_LABELS,
                ).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-2">
              <span className="text-sm font-medium text-heading">
                Describe the incident
              </span>

              <textarea
                value={description}
                onChange={(event) =>
                  setDescription(event.target.value)
                }
                rows={5}
                minLength={10}
                maxLength={1000}
                required
                disabled={isSubmitting}
                placeholder="Explain what happened..."
                className="w-full resize-y rounded-lg border border-slate-300 bg-white p-3 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </label>

            <p className="text-right text-xs text-muted">
              {description.length}/1000 characters
            </p>

            <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-3">
              <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-muted" />

              <p className="text-xs leading-relaxed text-muted">
                Your report is confidential and intended
                for authorized administrative review.
                Submit accurate information only.
              </p>
            </div>

            <p className="text-xs font-medium text-red-700">
              This is not an emergency response service.
              If you are in immediate danger, contact
              emergency services at 112.
            </p>

            <Button
              type="submit"
              disabled={
                !category ||
                description.trim().length < 10 ||
                isSubmitting
              }
              isLoading={isSubmitting}
              className="bg-red-600 hover:bg-red-700"
            >
              {isSubmitting
                ? 'Submitting...'
                : 'Submit safety report'}
            </Button>

            {error && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={retry}
                className="block text-sm font-medium text-primary"
              >
                Check submission status
              </button>
            )}
          </form>
        )}
    </section>
  );
}
