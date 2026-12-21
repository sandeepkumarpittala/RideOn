import { Check } from 'lucide-react';

import type {
  ChatMessage,
} from '../../types/chat.types';

interface MessageBubbleProps {
  message: ChatMessage;
  isOwnMessage: boolean;
}

export default function MessageBubble({
  message,
  isOwnMessage,
}: MessageBubbleProps) {
  const timestamp = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(message.createdAt));

  return (
    <div
      className={`flex ${
        isOwnMessage
          ? 'justify-end'
          : 'justify-start'
      }`}
    >
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-3 sm:max-w-[70%] ${
          isOwnMessage
            ? 'rounded-br-sm bg-primary text-white'
            : 'rounded-bl-sm border border-slate-200 bg-white text-heading'
        }`}
      >
        <p className="whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed">
          {message.content}
        </p>

        <div
          className={`mt-2 flex items-center justify-end gap-1.5 text-[11px] ${
            isOwnMessage
              ? 'text-green-100'
              : 'text-muted'
          }`}
        >
          <time dateTime={message.createdAt}>
            {timestamp}
          </time>

          {isOwnMessage && (
            <Check
              className="h-3.5 w-3.5"
              aria-label="Saved to server"
            />
          )}
        </div>
      </div>
    </div>
  );
}
