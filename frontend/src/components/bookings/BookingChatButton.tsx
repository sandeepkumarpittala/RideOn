import {
  useEffect,
  useState,
} from 'react';

import { Link } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';

import { useAuth } from '../../hooks/useAuth';

import {
  getChatUnreadCount,
} from '../../services/chat.service';

import type {
  BookingStatus,
} from '../../types/booking.types';

interface BookingChatButtonProps {
  bookingId: string;
  status: BookingStatus;
  from: 'passenger' | 'driver';
}

interface UnreadIndicatorProps {
  bookingId: string;
  token: string;
}

function UnreadIndicator({
  bookingId,
  token,
}: UnreadIndicatorProps) {
  const [unreadCount, setUnreadCount] =
    useState(0);

  useEffect(() => {
    let active = true;
    let loading = false;

    const controller = new AbortController();

    async function refreshUnreadCount() {
      if (
        !active ||
        loading ||
        document.hidden
      ) {
        return;
      }

      loading = true;

      try {
        const response = await getChatUnreadCount(
          bookingId,
          token,
          controller.signal,
        );

        if (active && response.success) {
          setUnreadCount(
            response.data.unreadCount,
          );
        }
      } catch {
        if (active) {
          setUnreadCount(0);
        }
      } finally {
        loading = false;
      }
    }

    function handleVisibilityChange() {
      if (!document.hidden) {
        void refreshUnreadCount();
      }
    }

    function handleFocus() {
      void refreshUnreadCount();
    }

    void refreshUnreadCount();

    const timer = setInterval(() => {
      void refreshUnreadCount();
    }, 60000);

    window.addEventListener(
      'focus',
      handleFocus,
    );

    document.addEventListener(
      'visibilitychange',
      handleVisibilityChange,
    );

    return () => {
      active = false;

      controller.abort();

      clearInterval(timer);

      window.removeEventListener(
        'focus',
        handleFocus,
      );

      document.removeEventListener(
        'visibilitychange',
        handleVisibilityChange,
      );
    };
  }, [bookingId, token]);

  if (unreadCount <= 0) {
    return null;
  }

  return (
    <span
      aria-label={`${unreadCount} unread messages`}
      className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-xs font-semibold text-white"
    >
      {unreadCount > 99 ? '99+' : unreadCount}
    </span>
  );
}

export default function BookingChatButton({
  bookingId,
  status,
  from,
}: BookingChatButtonProps) {
  const { token, user } = useAuth();

  const canSend =
    status === 'confirmed' ||
    status === 'in_progress';

  return (
    <Link
      to={`/chat/${encodeURIComponent(bookingId)}?from=${from}`}
      className="inline-flex items-center justify-center gap-2 rounded-lg border border-primary px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary-light"
    >
      <MessageCircle
        className="h-4 w-4"
        aria-hidden="true"
      />

      {canSend
        ? from === 'driver'
          ? 'Chat with passenger'
          : 'Chat with driver'
        : 'View conversation'}

      {token && user && (
        <UnreadIndicator
          key={`${user.id}:${bookingId}:${token}`}
          bookingId={bookingId}
          token={token}
        />
      )}
    </Link>
  );
}
