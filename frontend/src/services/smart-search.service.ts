import api from './api';

import type {
  SmartSearchRequest,
  SmartSearchResponse,
} from '../types/smart-search.types';

// Search rides using geographic route matching
export async function smartSearchRides(
  payload: SmartSearchRequest,
  signal?: AbortSignal,
): Promise<SmartSearchResponse> {
  const response =
    await api.post<SmartSearchResponse>(
      '/rides/smart-search',
      payload,
      {
        signal,
      },
    );

  return response.data;
}