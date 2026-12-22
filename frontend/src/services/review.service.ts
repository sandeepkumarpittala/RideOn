import api from './api';

import type {
  Review,
  ReviewEligibility,
  CreateReviewInput,
  UserReputation,
  ReceivedReviews,
  ReviewHistoryQuery,
  ReviewApiResponse,
} from '../types/review.types';

export const getReviewEligibility = async (
  bookingId: string,
  token: string,
  signal?: AbortSignal,
): Promise<ReviewApiResponse<ReviewEligibility>> => {
  const response = await api.get<
    ReviewApiResponse<ReviewEligibility>
  >(
    `/reviews/booking/${encodeURIComponent(bookingId)}/eligibility`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal,
    },
  );

  return response.data;
};

export const submitReview = async (
  input: CreateReviewInput,
  token: string,
  signal?: AbortSignal,
): Promise<ReviewApiResponse<{ review: Review }>> => {
  const response = await api.post<
    ReviewApiResponse<{ review: Review }>
  >(
    '/reviews',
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

export const getUserReputation = async (
  userId: string,
  token: string,
  signal?: AbortSignal,
): Promise<ReviewApiResponse<UserReputation>> => {
  const response = await api.get<
    ReviewApiResponse<UserReputation>
  >(
    `/reviews/user/${encodeURIComponent(userId)}/reputation`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal,
    },
  );

  return response.data;
};

export const getReceivedReviews = async (
  userId: string,
  token: string,
  query: ReviewHistoryQuery = {},
  signal?: AbortSignal,
): Promise<ReviewApiResponse<ReceivedReviews>> => {
  const response = await api.get<
    ReviewApiResponse<ReceivedReviews>
  >(
    `/reviews/user/${encodeURIComponent(userId)}`,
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
