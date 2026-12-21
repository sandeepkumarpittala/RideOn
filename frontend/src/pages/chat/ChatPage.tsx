import {
  Link,
  useParams,
  useSearchParams,
} from 'react-router-dom';

import {
  LockKeyhole,
  ShieldCheck,
} from 'lucide-react';

import { useAuth } from '../../hooks/useAuth';
import { useChat } from '../../hooks/useChat';

import ChatHeader from '../../components/chat/ChatHeader';
import MessageList from '../../components/chat/MessageList';
import MessageInput from '../../components/chat/MessageInput';

interface ChatSessionProps {
  bookingId: string;
  token: string;
  userId: string;
  backTo: string;
}

function ChatSession({
  bookingId,
  token,
  userId,
  backTo,
}: ChatSessionProps) {
  const chat = useChat({
    bookingId,
    token,
    userId,
  });

  const canSend =
    chat.conversation?.canSend === true &&
    chat.connectionStatus === 'connected' &&
    !chat.isLoading &&
    !chat.error;

  return (
    <section className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <ChatHeader
          connectionStatus={chat.connectionStatus}
          conversation={chat.conversation}
          backTo={backTo}
          onRefresh={chat.refresh}
          onReconnect={chat.reconnect}
        />

        <div className="flex items-center justify-center gap-2 border-b border-green-100 bg-primary-light px-4 py-3 text-xs text-primary">
          <ShieldCheck className="h-4 w-4 shrink-0" />

          <span>
            Private conversation between booking participants
          </span>
        </div>

        {chat.error && (
          <div
            role="alert"
            className="border-b border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {chat.error}
          </div>
        )}

        {chat.isLoading || chat.conversation ? (
          <MessageList
            messages={chat.messages}
            userId={userId}
            isLoading={chat.isLoading}
            isLoadingOlder={chat.isLoadingOlder}
            hasMore={chat.hasMore}
            onLoadOlder={chat.loadOlderMessages}
          />
        ) : (
          <div className="flex min-h-72 flex-col items-center justify-center gap-3 p-6 text-center">
            <LockKeyhole className="h-10 w-10 text-muted" />

            <h2 className="font-semibold text-heading">
              Conversation unavailable
            </h2>

            <p className="text-sm text-muted">
              Refresh the conversation or return to your bookings.
            </p>

            <Link
              to={backTo}
              className="font-medium text-primary underline"
            >
              Back to bookings
            </Link>
          </div>
        )}

        {chat.sendError && (
          <div
            role="alert"
            className="bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {chat.sendError}
          </div>
        )}

        {chat.conversation &&
          !chat.conversation.canSend && (
            <div className="flex items-center gap-2 border-t border-slate-200 bg-slate-100 p-4 text-sm text-muted">
              <LockKeyhole className="h-4 w-4 shrink-0" />

              This conversation is read-only.
              You can still view previous messages.
            </div>
          )}

        {chat.conversation?.canSend && (
          <MessageInput
            disabled={!canSend}
            isSending={chat.isSending}
            onSend={chat.sendMessage}
          />
        )}
      </div>

      <p className="mt-4 text-center text-xs text-muted">
        Use chat to coordinate your ride.
        Never share passwords, OTPs or payment credentials.
      </p>
    </section>
  );
}

export default function ChatPage() {
  const { bookingId } = useParams<{
    bookingId: string;
  }>();

  const [searchParams] = useSearchParams();

  const { user, token } = useAuth();

  const backTo =
    searchParams.get('from') === 'driver'
      ? '/bookings/driver'
      : '/bookings/my';

  if (
    !bookingId ||
    !/^[a-fA-F0-9]{24}$/.test(bookingId)
  ) {
    return (
      <div className="mx-auto max-w-xl p-8 text-center">
        <h1 className="text-xl font-semibold text-heading">
          Invalid conversation
        </h1>

        <Link
          to={backTo}
          className="mt-4 inline-block text-primary underline"
        >
          Back to bookings
        </Link>
      </div>
    );
  }

  if (!user || !token) {
    return null;
  }

  return (
    <ChatSession
      key={`${user.id}:${bookingId}:${token}`}
      bookingId={bookingId.toLowerCase()}
      userId={user.id}
      token={token}
      backTo={backTo}
    />
  );
}
