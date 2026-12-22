import api from './api';

import type {
  SafetyReport,
  ReportEligibility,
  CreateReportInput,
  ReportHistoryQuery,
  ReportHistory,
  ReportApiResponse,
} from '../types/report.types';

export const getReportEligibility = async (
  bookingId: string,
  token: string,
  signal?: AbortSignal,
): Promise<ReportApiResponse<ReportEligibility>> => {
  const response = await api.get<
    ReportApiResponse<ReportEligibility>
  >(
    `/reports/booking/${encodeURIComponent(bookingId)}/eligibility`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal,
    },
  );

  return response.data;
};

export const submitReport = async (
  input: CreateReportInput,
  token: string,
  signal?: AbortSignal,
): Promise<ReportApiResponse<{ report: SafetyReport }>> => {
  const response = await api.post<
    ReportApiResponse<{ report: SafetyReport }>
  >(
    '/reports',
    input,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal,
    },
  );

  return response.data;
};

export const getMyReports = async (
  token: string,
  query: ReportHistoryQuery = {},
  signal?: AbortSignal,
): Promise<ReportApiResponse<ReportHistory>> => {
  const response = await api.get<
    ReportApiResponse<ReportHistory>
  >(
    '/reports/my',
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      params: query,
      signal,
    },
  );

  return response.data;
};

export const getMyReportById = async (
  reportId: string,
  token: string,
  signal?: AbortSignal,
): Promise<ReportApiResponse<{ report: SafetyReport }>> => {
  const response = await api.get<
    ReportApiResponse<{ report: SafetyReport }>
  >(
    `/reports/my/${encodeURIComponent(reportId)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal,
    },
  );

  return response.data;
};
