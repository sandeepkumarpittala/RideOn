export interface AdminDashboard {
  users: {
    total: number;
    active: number;
    inactive: number;
    administrators: number;
  };

  vehicles: {
    total: number;
  };

  rides: {
    total: number;
    published: number;
    booked: number;
    inProgress: number;
    completed: number;
    cancelled: number;
    expired: number;
  };

  bookings: {
    total: number;
    confirmed: number;
    inProgress: number;
    completed: number;
    cancelled: number;
  };

  reviews: {
    total: number;
  };

  reports: {
    total: number;
    pending: number;
    underReview: number;
    resolved: number;
    dismissed: number;
  };

  generatedAt: string;
}

export interface AdminUser {
  _id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  isActive: boolean;
  createdAt: string;
}

export interface AdminRide {
  _id: string;
  driver: string;
  vehicle: string;
  origin: { address: string };
  destination: { address: string };
  departureTime: string;
  price: number;
  totalSeats: number;
  availableSeats: number;
  status: string;
}

export interface AdminBooking {
  _id: string;
  ride: string;
  driver: string;
  passenger: string;
  price: number;
  status: string;
  createdAt: string;
}

export type AdminReportStatus =
  | 'pending'
  | 'under_review'
  | 'resolved'
  | 'dismissed';

export interface AdminReport {
  _id: string;
  booking: string;
  reporter: string;
  reportedUser: string;
  category: string;
  status: AdminReportStatus;
  description?: string;
  adminNotes?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  createdAt: string;
}

export interface AdminReview {
  _id: string;
  booking: string;
  reviewer: string;
  recipient: string;
  recipientRole: 'driver' | 'passenger';
  rating: number;
  comment: string;
  isHidden?: boolean;
  createdAt: string;
}

export interface AdminAuditLog {
  _id: string;
  actor: string;
  action: string;
  targetType: string;
  targetId: string;
  previousValue: string;
  newValue: string;
  reason: string;
  createdAt: string;
}

export interface AdminPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface AdminList<T> {
  items: T[];
  pagination: AdminPagination;
}

export interface AdminResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export type AdminQuery = Record<
  string,
  string | number
>;

export type AdminLoader<T> = (
  token: string,
  params: AdminQuery,
  signal?: AbortSignal,
) => Promise<AdminList<T>>;
