import {
  useEffect,
  useState,
  type ReactNode,
} from 'react';

import {
  LayoutDashboard,
  Users,
  Bike,
  CalendarDays,
  Flag,
  Star,
  ClipboardList,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';

import { useAuth } from '../../hooks/useAuth';

import Button from '../../components/ui/Button';
import Alert from '../../components/ui/Alert';
import Spinner from '../../components/ui/Spinner';

import AdminTable from '../../components/admin/AdminTable';

import AdminOverview from '../../components/admin/AdminOverview';

import AdminActionDialog, {
  AdminDialog,
  type AdminAction,
} from '../../components/admin/AdminActionDialog';

import {
  getAdminUsers,
  getAdminRides,
  getAdminBookings,
  getAdminReports,
  getAdminReport,
  getAdminReviews,
  getAdminAuditLogs,
  updateAdminUserStatus,
  updateAdminReportStatus,
  updateAdminReviewVisibility,
  getAdminError,
} from '../../services/admin.service';

import type {
  AdminReport,
  AdminReportStatus,
} from '../../types/admin.types';

type AdminTab =
  | 'overview'
  | 'users'
  | 'rides'
  | 'bookings'
  | 'reports'
  | 'reviews'
  | 'audit';

const menu = [
  {
    id: 'overview',
    label: 'Overview',
    icon: LayoutDashboard,
  },
  {
    id: 'users',
    label: 'Users',
    icon: Users,
  },
  {
    id: 'rides',
    label: 'Rides',
    icon: Bike,
  },
  {
    id: 'bookings',
    label: 'Bookings',
    icon: CalendarDays,
  },
  {
    id: 'reports',
    label: 'Safety reports',
    icon: Flag,
  },
  {
    id: 'reviews',
    label: 'Reviews',
    icon: Star,
  },
  {
    id: 'audit',
    label: 'Audit logs',
    icon: ClipboardList,
  },
] as const;

function Cell({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <td className="px-4 py-4 align-top text-sm text-slate-700">
      {children}
    </td>
  );
}

function Status({
  value,
}: {
  value: string;
}) {
  const positive = [
    'active',
    'completed',
    'resolved',
    'published',
    'visible',
    'confirmed',
  ].includes(value);

  const negative = [
    'inactive',
    'cancelled',
    'hidden',
    'expired',
  ].includes(value);

  const color = positive
    ? 'bg-green-100 text-green-800'
    : negative
      ? 'bg-red-100 text-red-800'
      : 'bg-slate-100 text-slate-700';

  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${color}`}
    >
      {value.replaceAll('_', ' ')}
    </span>
  );
}

function RecordId({
  value,
}: {
  value: string;
}) {
  return (
    <span
      title={value}
      className="font-mono text-xs text-muted"
    >
      {value}
    </span>
  );
}

function formatDate(value?: string) {
  return value
    ? new Date(value).toLocaleDateString('en-IN')
    : '-';
}

interface ReportDialogProps {
  token: string;
  reportId: string;
  onClose: () => void;

  onAction: (
    report: AdminReport,
    status: Exclude<AdminReportStatus, 'pending'>,
  ) => void;
}

function ReportDialog({
  token,
  reportId,
  onClose,
  onAction,
}: ReportDialogProps) {
  const [report, setReport] =
    useState<AdminReport | null>(null);

  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    void getAdminReport(
      token,
      reportId,
      controller.signal,
    )
      .then((data) => {
        if (!controller.signal.aborted) {
          setReport(data);
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setError(getAdminError(error));
        }
      });

    return () => controller.abort();
  }, [token, reportId]);

  return (
    <AdminDialog
      title="Safety report details"
      onClose={onClose}
    >
      {error && (
        <Alert variant="error">{error}</Alert>
      )}

      {!report && !error && (
        <Spinner size="lg" />
      )}

      {report && (
        <div className="space-y-4 text-sm">

          <Status value={report.status} />

          <dl className="space-y-2 break-all">
            <div>
              <dt className="font-semibold">
                Report category
              </dt>
              <dd>
                {report.category.replaceAll('_', ' ')}
              </dd>
            </div>

            <div>
              <dt className="font-semibold">
                Reporter
              </dt>
              <dd>{report.reporter}</dd>
            </div>

            <div>
              <dt className="font-semibold">
                Reported user
              </dt>
              <dd>{report.reportedUser}</dd>
            </div>

            <div>
              <dt className="font-semibold">
                Booking
              </dt>
              <dd>{report.booking}</dd>
            </div>
          </dl>

          <div className="rounded-lg bg-slate-50 p-4">
            <p className="mb-2 font-semibold">
              Description
            </p>

            <p className="whitespace-pre-wrap break-words">
              {report.description}
            </p>
          </div>

          {report.adminNotes && (
            <div className="rounded-lg border border-slate-200 p-4">
              <p className="mb-2 font-semibold">
                Previous moderation notes
              </p>

              <p className="whitespace-pre-wrap break-words">
                {report.adminNotes}
              </p>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2">

            <Button
              variant="secondary"
              onClick={onClose}
            >
              Close
            </Button>

            {report.status === 'pending' && (
              <Button onClick={() =>
                onAction(report, 'under_review')
              }>
                Start review
              </Button>
            )}

            {report.status === 'under_review' && (
              <>
                <Button
                  variant="outline"
                  onClick={() =>
                    onAction(report, 'dismissed')
                  }
                >
                  Dismiss
                </Button>

                <Button onClick={() =>
                  onAction(report, 'resolved')
                }>
                  Resolve
                </Button>
              </>
            )}

          </div>
        </div>
      )}
    </AdminDialog>
  );
}

function AdminWorkspace({
  token,
}: {
  token: string;
}) {
  const [tab, setTab] =
    useState<AdminTab>('overview');

  const [revision, setRevision] = useState(0);

  const [action, setAction] =
    useState<AdminAction | null>(null);

  const [reportId, setReportId] =
    useState<string | null>(null);

  const [notice, setNotice] = useState('');

  function refresh() {
    setRevision((value) => value + 1);
  }

  function moderationSucceeded() {
    setAction(null);
    setNotice('Administrative action completed successfully.');
    refresh();
  }

  return (
    <section className="mx-auto max-w-[1500px] px-4 py-8 sm:px-6 lg:px-8">

      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">

        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-primary">
            <ShieldCheck className="h-5 w-5" />
            Administration
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-heading">
            Admin Dashboard
          </h1>
        </div>

        <Button
          variant="outline"
          onClick={refresh}
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>

      </header>

      <div className="flex flex-col gap-6 lg:flex-row">

        <aside className="lg:w-56 lg:shrink-0">
          <nav
            aria-label="Administration sections"
            className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-3 lg:flex-col"
          >
            {menu.map((item) => {
              const Icon = item.icon;

              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={tab === item.id}
                  onClick={() => {
                    setTab(item.id);
                    setNotice('');
                  }}
                  className={`flex items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium ${
                    tab === item.id
                      ? 'bg-primary text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="min-w-0 flex-1 space-y-5">

          {notice && (
            <Alert variant="success">
              {notice}
            </Alert>
          )}

          {tab === 'overview' && (
            <AdminOverview
              token={token}
              revision={revision}
            />
          )}

          {tab === 'users' && (
            <AdminTable
              token={token}
              load={getAdminUsers}
              revision={revision}
              searchable
              columns={[
                'User',
                'Role',
                'Status',
                'Joined',
                'Action',
              ]}
              filter={{
                key: 'status',
                label: 'All accounts',
                values: ['active', 'inactive'],
              }}
              renderRow={(user) => (
                <>
                  <Cell>
                    <p className="font-semibold">
                      {user.name}
                    </p>

                    <p className="mt-1 break-all text-xs text-muted">
                      {user.email}
                    </p>
                  </Cell>

                  <Cell>
                    <Status value={user.role} />
                  </Cell>

                  <Cell>
                    <Status
                      value={user.isActive
                        ? 'active'
                        : 'inactive'}
                    />
                  </Cell>

                  <Cell>
                    {formatDate(user.createdAt)}
                  </Cell>

                  <Cell>
                    {user.role === 'admin' ? (
                      <span className="text-xs text-muted">
                        Protected account
                      </span>
                    ) : (
                      <Button
                        size="sm"
                        variant={user.isActive
                          ? 'danger'
                          : 'outline'}
                        onClick={() => setAction({
                          title: user.isActive
                            ? 'Suspend account'
                            : 'Reactivate account',

                          description: `${
                            user.isActive
                              ? 'Suspend'
                              : 'Reactivate'
                          } the account of ${user.name}?`,

                          danger: user.isActive,

                          run: (reason) =>
                            updateAdminUserStatus(
                              token,
                              user._id,
                              !user.isActive,
                              reason,
                            ),
                        })}
                      >
                        {user.isActive
                          ? 'Suspend'
                          : 'Reactivate'}
                      </Button>
                    )}
                  </Cell>
                </>
              )}
            />
          )}

          {tab === 'rides' && (
            <AdminTable
              token={token}
              load={getAdminRides}
              revision={revision}
              columns={[
                'Route',
                'Driver ID',
                'Departure',
                'Price',
                'Status',
              ]}
              filter={{
                key: 'status',
                label: 'All rides',
                values: [
                  'published',
                  'booked',
                  'in_progress',
                  'completed',
                  'cancelled',
                  'expired',
                ],
              }}
              renderRow={(ride) => (
                <>
                  <Cell>
                    <p className="font-semibold">
                      {ride.origin.address}
                    </p>
                    <p className="text-muted">
                      To {ride.destination.address}
                    </p>
                  </Cell>

                  <Cell>
                    <RecordId value={ride.driver} />
                  </Cell>

                  <Cell>
                    {formatDate(ride.departureTime)}
                  </Cell>

                  <Cell>
                    ₹{ride.price}
                  </Cell>

                  <Cell>
                    <Status value={ride.status} />
                  </Cell>
                </>
              )}
            />
          )}

          {tab === 'bookings' && (
            <AdminTable
              token={token}
              load={getAdminBookings}
              revision={revision}
              columns={[
                'Booking ID',
                'Driver ID',
                'Passenger ID',
                'Price',
                'Status',
                'Created',
              ]}
              filter={{
                key: 'status',
                label: 'All bookings',
                values: [
                  'confirmed',
                  'in_progress',
                  'completed',
                  'cancelled',
                ],
              }}
              renderRow={(booking) => (
                <>
                  <Cell>
                    <RecordId value={booking._id} />
                  </Cell>

                  <Cell>
                    <RecordId value={booking.driver} />
                  </Cell>

                  <Cell>
                    <RecordId value={booking.passenger} />
                  </Cell>

                  <Cell>
                    ₹{booking.price}
                  </Cell>

                  <Cell>
                    <Status value={booking.status} />
                  </Cell>

                  <Cell>
                    {formatDate(booking.createdAt)}
                  </Cell>
                </>
              )}
            />
          )}

          {tab === 'reports' && (
            <AdminTable
              token={token}
              load={getAdminReports}
              revision={revision}
              columns={[
                'Category',
                'Reported user',
                'Status',
                'Submitted',
                'Action',
              ]}
              filter={{
                key: 'status',
                label: 'All reports',
                values: [
                  'pending',
                  'under_review',
                  'resolved',
                  'dismissed',
                ],
              }}
              renderRow={(report) => (
                <>
                  <Cell>
                    <span className="capitalize">
                      {report.category.replaceAll('_', ' ')}
                    </span>
                  </Cell>

                  <Cell>
                    <RecordId value={report.reportedUser} />
                  </Cell>

                  <Cell>
                    <Status value={report.status} />
                  </Cell>

                  <Cell>
                    {formatDate(report.createdAt)}
                  </Cell>

                  <Cell>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setReportId(report._id)}
                    >
                      View report
                    </Button>
                  </Cell>
                </>
              )}
            />
          )}

          {tab === 'reviews' && (
            <AdminTable
              token={token}
              load={getAdminReviews}
              revision={revision}
              columns={[
                'Rating',
                'Review',
                'Reviewer ID',
                'Visibility',
                'Action',
              ]}
              filter={{
                key: 'rating',
                label: 'All ratings',
                values: ['1', '2', '3', '4', '5'],
              }}
              renderRow={(review) => (
                <>
                  <Cell>
                    <span className="flex items-center gap-1 whitespace-nowrap font-semibold">
                      <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                      {review.rating}/5
                    </span>
                  </Cell>

                  <Cell>
                    <p className="max-w-sm whitespace-pre-wrap break-words">
                      {review.comment || 'No comment'}
                    </p>
                  </Cell>

                  <Cell>
                    <RecordId value={review.reviewer} />
                  </Cell>

                  <Cell>
                    <Status value={review.isHidden
                      ? 'hidden'
                      : 'visible'}
                    />
                  </Cell>

                  <Cell>
                    <Button
                      size="sm"
                      variant={review.isHidden
                        ? 'outline'
                        : 'danger'}
                      onClick={() => setAction({
                        title: review.isHidden
                          ? 'Restore review'
                          : 'Hide review',

                        description: review.isHidden
                          ? 'Restore this review and its rating to the public reputation.'
                          : 'Hide this review from public history and reputation calculations.',

                        danger: !review.isHidden,

                        run: (reason) =>
                          updateAdminReviewVisibility(
                            token,
                            review._id,
                            !review.isHidden,
                            reason,
                          ),
                      })}
                    >
                      {review.isHidden
                        ? 'Restore'
                        : 'Hide'}
                    </Button>
                  </Cell>
                </>
              )}
            />
          )}

          {tab === 'audit' && (
            <AdminTable
              token={token}
              load={getAdminAuditLogs}
              revision={revision}
              columns={[
                'Action',
                'Administrator',
                'Target',
                'Change',
                'Reason',
                'Date',
              ]}
              filter={{
                key: 'action',
                label: 'All actions',
                values: [
                  'user.status_changed',
                  'report.status_changed',
                  'review.visibility_changed',
                ],
              }}
              renderRow={(log) => (
                <>
                  <Cell>{log.action}</Cell>

                  <Cell>
                    <RecordId value={log.actor} />
                  </Cell>

                  <Cell>
                    <p>{log.targetType}</p>
                    <RecordId value={log.targetId} />
                  </Cell>

                  <Cell>
                    <p>{log.previousValue}</p>
                    <p className="font-semibold text-primary">
                      To {log.newValue}
                    </p>
                  </Cell>

                  <Cell>
                    <p className="max-w-sm whitespace-pre-wrap break-words">
                      {log.reason}
                    </p>
                  </Cell>

                  <Cell>
                    {formatDate(log.createdAt)}
                  </Cell>
                </>
              )}
            />
          )}

        </div>
      </div>

      {reportId && (
        <ReportDialog
          key={reportId}
          token={token}
          reportId={reportId}
          onClose={() => setReportId(null)}
          onAction={(report, status) => {
            setReportId(null);

            setAction({
              title: 'Update report status',

              description: `Change this report from ${
                report.status.replaceAll('_', ' ')
              } to ${
                status.replaceAll('_', ' ')
              }?`,

              run: (reason) =>
                updateAdminReportStatus(
                  token,
                  report._id,
                  status,
                  reason,
                ),
            });
          }}
        />
      )}

      {action && (
        <AdminActionDialog
          action={action}
          onClose={() => setAction(null)}
          onSuccess={moderationSucceeded}
        />
      )}

    </section>
  );
}

export default function AdminPage() {
  const { token, user } = useAuth();

  if (!token || user?.role !== 'admin') {
    return null;
  }

  return (
    <AdminWorkspace
      key={token}
      token={token}
    />
  );
}
