import {
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  getChatHistory,
  markChatMessagesRead,
} from '../services/chat.service';

import {
  createChatSocket,
} from '../services/socket.service';

import type {
  ChatSocket,
} from '../services/socket.service';

import {
  getApiErrorMessage,
} from '../utils/apiError';

import type {
  ChatMessage,
  ChatConversation,
  ChatConnectionStatus,
  ChatPagination,
} from '../types/chat.types';

function mergeMessages(
  existing: ChatMessage[],
  incoming: ChatMessage[],
): ChatMessage[] {
  const messages = new Map<string, ChatMessage>();

  for (const message of [...existing, ...incoming]) {
    const previous = messages.get(message.id);

    messages.set(message.id, {
      ...message,
      readAt: message.readAt ?? previous?.readAt ?? null,
    });
  }

  return Array.from(messages.values()).sort(
    (first, second) =>
      first.createdAt.localeCompare(second.createdAt) ||
      first.id.localeCompare(second.id),
  );
}

interface UseChatOptions {
  bookingId: string;
  token: string;
  userId: string;
}

interface ChatActions {
  sendMessage: (content: string) => Promise<boolean>;
  loadOlderMessages: () => Promise<void>;
  refresh: () => Promise<void>;
  reconnect: () => void;
}

export function useChat({
  bookingId,
  token,
  userId,
}: UseChatOptions) {
  const [messages, setMessages] =
    useState<ChatMessage[]>([]);

  const [conversation, setConversation] =
    useState<ChatConversation | null>(null);

  const [connectionStatus, setConnectionStatus] =
    useState<ChatConnectionStatus>('connecting');

  const [isLoading, setIsLoading] = useState(true);

  const [isLoadingOlder, setIsLoadingOlder] =
    useState(false);

  const [isSending, setIsSending] = useState(false);

  const [hasMore, setHasMore] = useState(false);

  const [error, setError] = useState('');

  const [sendError, setSendError] = useState('');

  const actionsRef = useRef<ChatActions | null>(null);

  useEffect(() => {
    let active = true;
    let authorized = false;
    let sending = false;
    let loadingHistory = false;
    let loadingOlder = false;
    let markingRead = false;
    let readPending = false;

    let pagination: ChatPagination | null = null;

    let readTimer: ReturnType<typeof setTimeout> | null =
      null;

    const controller = new AbortController();

    const socket: ChatSocket = createChatSocket(token);

    function handleAccessFailure() {
      authorized = false;
      setMessages([]);
      setConversation(null);
      setHasMore(false);
    }

    function scheduleMarkRead() {
      if (!active || !authorized || document.hidden) {
        return;
      }

      readPending = true;

      if (readTimer || markingRead) {
        return;
      }

      readTimer = setTimeout(() => {
        readTimer = null;
        void markRead();
      }, 500);
    }

    async function markRead() {
      if (
        !active ||
        !authorized ||
        markingRead ||
        document.hidden
      ) {
        return;
      }

      markingRead = true;
      readPending = false;

      try {
        await markChatMessagesRead(
          bookingId,
          token,
          controller.signal,
        );
      } catch {
        // Read status can be synchronized later.
      } finally {
        markingRead = false;

        if (active && readPending) {
          scheduleMarkRead();
        }
      }
    }

    async function refreshHistory() {
      if (!active || loadingHistory || loadingOlder) {
        return;
      }

      loadingHistory = true;

      try {
        const response = await getChatHistory(
          bookingId,
          token,
          { page: 1, limit: 30 },
          controller.signal,
        );

        if (!active) return;

        const data = response.data;

        authorized = true;
        pagination = data.pagination;

        setConversation({
          bookingId: data.bookingId,
          bookingStatus: data.bookingStatus,
          canSend: data.canSend,
        });

        setMessages((previous) =>
          mergeMessages(previous, data.messages),
        );

        setHasMore(data.pagination.hasMore);
        setError('');

        if (data.unreadCount > 0) {
          scheduleMarkRead();
        }
      } catch (requestError) {
        if (!active) return;

        handleAccessFailure();

        setError(getApiErrorMessage(requestError));
      } finally {
        loadingHistory = false;

        if (active) {
          setIsLoading(false);
        }
      }
    }

    async function loadOlderMessages() {
      if (
        !active ||
        !authorized ||
        loadingOlder ||
        loadingHistory ||
        !pagination?.hasMore
      ) {
        return;
      }

      loadingOlder = true;
      setIsLoadingOlder(true);

      try {
        const response = await getChatHistory(
          bookingId,
          token,
          {
            page: pagination.page + 1,
            limit: pagination.limit,
          },
          controller.signal,
        );

        if (!active) return;

        const data = response.data;

        pagination = data.pagination;

        setConversation({
          bookingId: data.bookingId,
          bookingStatus: data.bookingStatus,
          canSend: data.canSend,
        });

        setMessages((previous) =>
          mergeMessages(previous, data.messages),
        );

        setHasMore(data.pagination.hasMore);
        setError('');
      } catch (requestError) {
        if (active) {
          handleAccessFailure();
          setError(getApiErrorMessage(requestError));
        }
      } finally {
        loadingOlder = false;

        if (active) {
          setIsLoadingOlder(false);
        }
      }
    }

    function handleMessage(message: ChatMessage) {
      if (
        !active ||
        !authorized ||
        message.bookingId !== bookingId ||
        (
          message.senderId !== userId &&
          message.recipientId !== userId
        )
      ) {
        return;
      }

      setMessages((previous) =>
        mergeMessages(previous, [message]),
      );

      if (message.recipientId === userId) {
        scheduleMarkRead();
      }
    }

    function handleConnect() {
      if (!active) return;

      setConnectionStatus('connected');

      socket.timeout(10000).emit(
        'chat:join',
        { bookingId },
        (socketError, response) => {
          if (!active || !socket.connected) return;

          if (socketError || !response) {
            setError(
              'Unable to verify the conversation. Please refresh.',
            );
            return;
          }

          if (!response.success) {
            handleAccessFailure();

            setError(
              response.message ??
                'Conversation is unavailable.',
            );

            return;
          }

          authorized = true;

          setConversation(response.data);

          void refreshHistory();
        },
      );
    }

    function handleDisconnect() {
      if (!active) return;

      setConnectionStatus('disconnected');
    }

    function handleConnectError() {
      if (!active) return;

      setConnectionStatus('error');
    }

    function handleReconnectAttempt() {
      if (active) {
        setConnectionStatus('connecting');
      }
    }

    function handleVisibilityChange() {
      if (!document.hidden && active) {
        void refreshHistory();
        scheduleMarkRead();
      }
    }

    async function sendMessage(
      content: string,
    ): Promise<boolean> {
      const trimmed = content.trim();

      if (!active || sending) {
        return false;
      }

      if (!trimmed || trimmed.length > 1000) {
        setSendError(
          'Enter a message between 1 and 1000 characters.',
        );

        return false;
      }

      if (!authorized || !socket.connected) {
        setSendError(
          'Chat is not connected. Please reconnect.',
        );

        return false;
      }

      sending = true;

      setIsSending(true);
      setSendError('');

      try {
        return await new Promise<boolean>((resolve) => {
          socket.timeout(10000).emit(
            'chat:send',
            {
              bookingId,
              content: trimmed,
            },
            (socketError, response) => {
              if (!active) {
                resolve(false);
                return;
              }

              if (socketError || !response) {
                setSendError(
                  'Delivery could not be confirmed. Check your message history before sending again.',
                );

                void refreshHistory();

                resolve(false);
                return;
              }

              if (!response.success) {
                setSendError(
                  response.message ??
                    'Unable to send the message.',
                );

                if (
                  response.statusCode === 409 ||
                  response.statusCode === 403 ||
                  response.statusCode === 404 ||
                  response.statusCode === 401
                ) {
                  void refreshHistory();
                }

                resolve(false);
                return;
              }

              setMessages((previous) =>
                mergeMessages(previous, [response.data]),
              );

              resolve(true);
            },
          );
        });
      } finally {
        sending = false;

        if (active) {
          setIsSending(false);
        }
      }
    }

    actionsRef.current = {
      sendMessage,
      loadOlderMessages,
      refresh: refreshHistory,

      reconnect: () => {
        if (!active || socket.connected) return;

        setConnectionStatus('connecting');
        socket.connect();
      },
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.on('chat:message', handleMessage);

    socket.io.on(
      'reconnect_attempt',
      handleReconnectAttempt,
    );

    document.addEventListener(
      'visibilitychange',
      handleVisibilityChange,
    );

    socket.connect();

    void refreshHistory();

    const refreshTimer = setInterval(() => {
      if (!document.hidden && active) {
        void refreshHistory();
      }
    }, 30000);

    return () => {
      active = false;

      actionsRef.current = null;

      controller.abort();

      clearInterval(refreshTimer);

      if (readTimer) {
        clearTimeout(readTimer);
      }

      document.removeEventListener(
        'visibilitychange',
        handleVisibilityChange,
      );

      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.off('chat:message', handleMessage);

      socket.io.off(
        'reconnect_attempt',
        handleReconnectAttempt,
      );

      socket.disconnect();
    };
  }, [bookingId, token, userId]);

  async function sendMessage(content: string) {
    if (!conversation?.canSend) {
      setSendError('This conversation is read-only.');
      return false;
    }

    return (
      actionsRef.current?.sendMessage(content) ??
      false
    );
  }

  async function loadOlderMessages() {
    await actionsRef.current?.loadOlderMessages();
  }

  async function refresh() {
    await actionsRef.current?.refresh();
  }

  function reconnect() {
    actionsRef.current?.reconnect();
  }

  return {
    messages,
    conversation,
    connectionStatus,
    isLoading,
    isLoadingOlder,
    isSending,
    hasMore,
    error,
    sendError,
    sendMessage,
    loadOlderMessages,
    refresh,
    reconnect,
  };
}
