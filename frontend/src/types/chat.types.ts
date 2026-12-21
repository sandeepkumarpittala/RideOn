import type { BookingStatus } from './booking.types';

export interface ChatMessage {
  id: string;
  bookingId: string;
  senderId: string;
  recipientId: string;
  content: string;
  readAt: string | null;
  createdAt: string;
}

export interface ChatPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface ChatConversation {
  bookingId: string;
  bookingStatus: BookingStatus;
  canSend: boolean;
}

export interface ChatHistory extends ChatConversation {
  messages: ChatMessage[];
  unreadCount: number;
  pagination: ChatPagination;
}

export interface ChatUnreadCount {
  bookingId: string;
  unreadCount: number;
}

export interface ChatReadResult {
  bookingId: string;
  updatedCount: number;
  readAt: string;
}

export interface ChatHistoryQuery {
  page?: number;
  limit?: number;
}

export interface SendChatMessageInput {
  bookingId: string;
  content: string;
}

export interface JoinChatInput {
  bookingId: string;
}

export interface ChatApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export type ChatSocketAck<T> =
  | {
      success: true;
      data: T;
    }
  | {
      success: false;
      message?: string;
      statusCode?: number;
    };

export type ChatConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'error';

export interface ServerToClientEvents {
  'chat:message': (message: ChatMessage) => void;
}

export interface ClientToServerEvents {
  'chat:join': (
    payload: JoinChatInput,
    callback: (
      response: ChatSocketAck<ChatConversation>,
    ) => void,
  ) => void;

  'chat:send': (
    payload: SendChatMessageInput,
    callback: (
      response: ChatSocketAck<ChatMessage>,
    ) => void,
  ) => void;
}
