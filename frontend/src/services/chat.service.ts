import api from './api';

import type {
  ChatApiResponse,
  ChatHistory,
  ChatHistoryQuery,
  ChatUnreadCount,
  ChatReadResult,
} from '../types/chat.types';

export async function getChatHistory(
  bookingId: string,
  token: string,
  query: ChatHistoryQuery = {},
  signal?: AbortSignal,
): Promise<ChatApiResponse<ChatHistory>> {
  const response = await api.get<
    ChatApiResponse<ChatHistory>
  >(
    `/chat/${encodeURIComponent(bookingId)}/messages`,
    {
      params: query,
      signal,
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}

export async function getChatUnreadCount(
  bookingId: string,
  token: string,
  signal?: AbortSignal,
): Promise<ChatApiResponse<ChatUnreadCount>> {
  const response = await api.get<
    ChatApiResponse<ChatUnreadCount>
  >(
    `/chat/${encodeURIComponent(bookingId)}/unread`,
    {
      signal,
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}

export async function markChatMessagesRead(
  bookingId: string,
  token: string,
  signal?: AbortSignal,
): Promise<ChatApiResponse<ChatReadResult>> {
  const response = await api.patch<
    ChatApiResponse<ChatReadResult>
  >(
    `/chat/${encodeURIComponent(bookingId)}/read`,
    {},
    {
      signal,
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  return response.data;
}
