import type {
  BookingStatus,
} from './booking.types';

export type ReportCategory =
  | 'unsafe_driving'
  | 'harassment'
  | 'inappropriate_behavior'
  | 'fraud'
  | 'no_show'
  | 'other';

export type ReportStatus =
  | 'pending'
  | 'under_review'
  | 'resolved'
  | 'dismissed';

export interface SafetyReport {
  id: string;
  bookingId: string;
  reportedUserId: string;
  category: ReportCategory;
  description: string;
  status: ReportStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ReportedUser {
  id: string;
  name: string;
}

export interface ReportEligibility {
  bookingId: string;
  bookingStatus: BookingStatus;
  canReport: boolean;
  hasReported: boolean;
  reason: string | null;
  reportedUser: ReportedUser | null;
  existingReport: SafetyReport | null;
}

export interface CreateReportInput {
  bookingId: string;
  category: ReportCategory;
  description: string;
}

export interface ReportHistoryQuery {
  page?: number;
  limit?: number;
}

export interface ReportPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface ReportHistory {
  reports: SafetyReport[];
  pagination: ReportPagination;
}

export interface ReportApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export const REPORT_CATEGORY_LABELS:
  Record<ReportCategory, string> = {
    unsafe_driving: 'Unsafe driving',
    harassment: 'Harassment',
    inappropriate_behavior: 'Inappropriate behaviour',
    fraud: 'Fraud or misleading information',
    no_show: 'Did not show up',
    other: 'Other safety concern',
  };

export const REPORT_STATUS_LABELS:
  Record<ReportStatus, string> = {
    pending: 'Pending',
    under_review: 'Under review',
    resolved: 'Resolved',
    dismissed: 'Dismissed',
  };
