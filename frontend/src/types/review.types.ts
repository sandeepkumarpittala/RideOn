import type {
  BookingStatus,
} from './booking.types';

export type ReviewRole =
  | 'driver'
  | 'passenger';

export interface Review {
  id: string;
  bookingId: string;
  reviewerId: string;
  recipientId: string;
  recipientRole: ReviewRole;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface ReviewRecipient {
  id: string;
  name: string;
  role: ReviewRole;
}

export interface ReviewEligibility {
  bookingId: string;
  bookingStatus: BookingStatus;
  canReview: boolean;
  hasReviewed: boolean;
  reason: string | null;
  recipient: ReviewRecipient | null;
  existingReview: Review | null;
}

export interface CreateReviewInput {
  bookingId: string;
  rating: number;
  comment?: string;
}

export interface RatingSummary {
  averageRating: number | null;
  reviewCount: number;
}

export interface UserReputation {
  userId: string;
  name: string;
  overall: RatingSummary;
  asDriver: RatingSummary;
  asPassenger: RatingSummary;
}

export interface ReceivedReview {
  id: string;
  recipientRole: ReviewRole;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface ReviewPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface ReviewHistoryQuery {
  page?: number;
  limit?: number;
  role?: ReviewRole;
}

export interface ReceivedReviews {
  reputation: UserReputation;
  reviews: ReceivedReview[];
  pagination: ReviewPagination;
}

export interface ReviewApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}
