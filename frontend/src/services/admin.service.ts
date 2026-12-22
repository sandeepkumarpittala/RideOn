import axios from 'axios';

import api from './api';

import type {
  AdminDashboard,
  AdminUser,
  AdminRide,
  AdminBooking,
  AdminReport,
  AdminReportStatus,
  AdminReview,
  AdminAuditLog,
  AdminList,
  AdminResponse,
  AdminQuery,
} from '../types/admin.types';

const headers = (token: string) => ({
  Authorization: `Bearer ${token}`,
});

async function getResource<T>(
  path: string,
  token: string,
  params?: AdminQuery,
  signal?: AbortSignal,
): Promise<T> {
  const response = await api.get<AdminResponse<T>>(
    `/admin${path}`,
    {
      headers: headers(token),
      params,
      signal,
    },
  );

  return response.data.data;
}

async function patchResource<T>(
  path: string,
  token: string,
  body: object,
): Promise<T> {
  const response = await api.patch<AdminResponse<T>>(
    `/admin${path}`,
    body,
    {
      headers: headers(token),
    },
  );

  return response.data.data;
}

export const getAdminDashboard = (
  token: string,
  signal?: AbortSignal,
) => getResource<AdminDashboard>(
  '/dashboard',
  token,
  undefined,
  signal,
);

export const getAdminUsers = (
  token: string,
  params: AdminQuery,
  signal?: AbortSignal,
) => getResource<AdminList<AdminUser>>(
  '/users',
  token,
  params,
  signal,
);

export const getAdminRides = (
  token: string,
  params: AdminQuery,
  signal?: AbortSignal,
) => getResource<AdminList<AdminRide>>(
  '/rides',
  token,
  params,
  signal,
);

export const getAdminBookings = (
  token: string,
  params: AdminQuery,
  signal?: AbortSignal,
) => getResource<AdminList<AdminBooking>>(
  '/bookings',
  token,
  params,
  signal,
);

export const getAdminReports = (
  token: string,
  params: AdminQuery,
  signal?: AbortSignal,
) => getResource<AdminList<AdminReport>>(
  '/reports',
  token,
  params,
  signal,
);

export const getAdminReport = (
  token: string,
  reportId: string,
  signal?: AbortSignal,
) => getResource<AdminReport>(
  `/reports/${reportId}`,
  token,
  undefined,
  signal,
);

export const getAdminReviews = (
  token: string,
  params: AdminQuery,
  signal?: AbortSignal,
) => getResource<AdminList<AdminReview>>(
  '/reviews',
  token,
  params,
  signal,
);

export const getAdminAuditLogs = (
  token: string,
  params: AdminQuery,
  signal?: AbortSignal,
) => getResource<AdminList<AdminAuditLog>>(
  '/audit-logs',
  token,
  params,
  signal,
);

export const updateAdminUserStatus = (
  token: string,
  userId: string,
  isActive: boolean,
  reason: string,
) => patchResource<AdminUser>(
  `/users/${userId}/status`,
  token,
  { isActive, reason },
);

export const updateAdminReportStatus = (
  token: string,
  reportId: string,
  status: Exclude<AdminReportStatus, 'pending'>,
  reason: string,
) => patchResource<AdminReport>(
  `/reports/${reportId}/status`,
  token,
  { status, reason },
);

export const updateAdminReviewVisibility = (
  token: string,
  reviewId: string,
  isHidden: boolean,
  reason: string,
) => patchResource<AdminReview>(
  `/reviews/${reviewId}/visibility`,
  token,
  { isHidden, reason },
);

export function getAdminError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;

    if (typeof message === 'string') {
      return message;
    }
  }

  return 'Unable to complete the request. Please try again.';
}
