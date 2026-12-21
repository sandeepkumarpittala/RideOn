import {
  useEffect,
  useRef,
} from 'react';

import { MessageCircle } from 'lucide-react';

import MessageBubble from './MessageBubble';
import Button from '../ui/Button';
import Spinner from '../ui/Spinner';

import type {
  ChatMessage,
} from '../../types/chat.types';

interface MessageListProps {
  messages: ChatMessage[];
  userId: string;
  isLoading: boolean;
  isLoadingOlder: boolean;
  hasMore: boolean;
  onLoadOlder: () => Promise<void>;
}

export default function MessageList({
  messages,
  userId,
  isLoading,
  isLoadingOlder,
  hasMore,
  onLoadOlder,
}: MessageListProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const previousLastId = useRef<string | undefined>(
    undefined,
  );

  const lastMessageId =
    messages[messages.length - 1]?.id;

  useEffect(() => {
    const container = containerRef.current;

    if (
      container &&
      lastMessageId &&
      lastMessageId !== previousLastId.current
    ) {
      container.scrollTop = container.scrollHeight;
    }

    previousLastId.current = lastMessageId;
  }, [lastMessageId]);

  async function handleLoadOlder() {
    const container = containerRef.current;

    if (!container) return;

    const oldHeight = container.scrollHeight;
    const oldTop = container.scrollTop;

    await onLoadOlder();

    requestAnimationFrame(() => {
      if (containerRef.current === container) {
        container.scrollTop =
          container.scrollHeight -
          oldHeight +
          oldTop;
      }
    });
  }

  return (
    <div
      ref={containerRef}
      className="h-[50vh] min-h-72 space-y-4 overflow-y-auto bg-slate-50 p-4 sm:p-6"
    >
      {isLoading ? (
        <div className="flex h-full items-center justify-center">
          <Spinner
            size="lg"
            label="Loading messages"
          />
        </div>
      ) : (
        <>
          {hasMore && (
            <div className="flex justify-center">
              <Button
                variant="outline"
                size="sm"
                isLoading={isLoadingOlder}
                onClick={() => void handleLoadOlder()}
              >
                Load older messages
              </Button>
            </div>
          )}

          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
              <div className="rounded-full bg-primary-light p-5">
                <MessageCircle
                  className="h-8 w-8 text-primary"
                  aria-hidden="true"
                />
              </div>

              <h2 className="font-semibold text-heading">
                No messages yet
              </h2>

              <p className="max-w-xs text-sm text-muted">
                Use this private conversation to
                coordinate your shared ride.
              </p>
            </div>
          ) : (
            messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                isOwnMessage={
                  message.senderId === userId
                }
              />
            ))
          )}
        </>
      )}
    </div>
  );
}
