import {
  ArrowLeft,
  MessageCircle,
  RefreshCw,
  WifiOff,
} from 'lucide-react';

import { Link } from 'react-router-dom';

import type {
  ChatConnectionStatus,
  ChatConversation,
} from '../../types/chat.types';

interface ChatHeaderProps {
  connectionStatus: ChatConnectionStatus;
  conversation: ChatConversation | null;
  backTo: string;
  onRefresh: () => Promise<void>;
  onReconnect: () => void;
}

const connectionLabels: Record<
  ChatConnectionStatus,
  string
> = {
  connecting: 'Connecting...',
  connected: 'Chat connected',
  disconnected: 'Disconnected',
  error: 'Connection unavailable',
};

export default function ChatHeader({
  connectionStatus,
  conversation,
  backTo,
  onRefresh,
  onReconnect,
}: ChatHeaderProps) {
  const connected =
    connectionStatus === 'connected';

  return (
    <header className="border-b border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <Link
          to={backTo}
          aria-label="Back to bookings"
          className="rounded-lg p-2 text-muted hover:bg-slate-100"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>

        <div className="rounded-full bg-primary-light p-3">
          <MessageCircle className="h-6 w-6 text-primary" />
        </div>

        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold text-heading">
            Ride conversation
          </h1>

          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                connected
                  ? 'bg-green-500'
                  : 'bg-amber-500'
              }`}
            />

            <span
              role="status"
              className="text-xs text-muted"
            >
              {connectionLabels[connectionStatus]}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void onRefresh()}
          aria-label="Refresh messages"
          title="Refresh messages"
          className="rounded-lg p-2 text-muted hover:bg-slate-100"
        >
          <RefreshCw className="h-5 w-5" />
        </button>
      </div>

      {conversation && (
        <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3">
          <p className="text-sm font-medium text-heading">
            Booking status
          </p>

          <p className="mt-1 text-sm capitalize text-muted">
            {conversation.bookingStatus.replaceAll('_', ' ')}
          </p>
        </div>
      )}

      {!connected &&
        connectionStatus !== 'connecting' && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            <span className="flex items-center gap-2">
              <WifiOff className="h-4 w-4" />
              Real-time messaging is unavailable.
            </span>

            <button
              type="button"
              onClick={onReconnect}
              className="font-semibold underline"
            >
              Reconnect
            </button>
          </div>
        )}
    </header>
  );
}
