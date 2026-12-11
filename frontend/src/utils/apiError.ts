
import axios from 'axios';
import type {
  ApiErrorResponse,
} from '../types/auth.types';

export function getApiErrorMessage(
  error: unknown,
): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    if (error.response?.data?.message) {
      return error.response.data.message;
    }

    if (error.code === 'ECONNABORTED') {
      return 'Request timed out. Please try again.';
    }

    if (!error.response) {
      return 'Unable to connect to the server. Please try again.';
    }

    return 'Request failed. Please try again.';
  }

  return 'An unexpected error occurred.';
}
