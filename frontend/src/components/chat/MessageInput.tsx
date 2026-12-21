import { useState } from 'react';

import type { FormEvent } from 'react';

import { Send } from 'lucide-react';

import Button from '../ui/Button';

interface MessageInputProps {
  disabled: boolean;
  isSending: boolean;
  onSend: (content: string) => Promise<boolean>;
}

export default function MessageInput({
  disabled,
  isSending,
  onSend,
}: MessageInputProps) {
  const [content, setContent] = useState('');

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    const trimmed = content.trim();

    if (
      disabled ||
      isSending ||
      !trimmed ||
      trimmed.length > 1000
    ) {
      return;
    }

    const success = await onSend(trimmed);

    if (success) {
      setContent('');
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="border-t border-slate-200 bg-white p-4"
    >
      <div className="flex items-end gap-3">
        <textarea
          aria-label="Chat message"
          value={content}
          onChange={(event) =>
            setContent(event.target.value)
          }
          placeholder={
            disabled
              ? 'Messaging is unavailable'
              : 'Type a message...'
          }
          disabled={disabled || isSending}
          maxLength={1000}
          rows={2}
          className="min-w-0 flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-heading outline-none focus:border-primary disabled:opacity-60"
        />

        <Button
          type="submit"
          isLoading={isSending}
          disabled={
            disabled ||
            !content.trim() ||
            content.length > 1000
          }
          className="h-12 w-12 shrink-0 p-0"
          aria-label="Send message"
        >
          <Send
            className="h-5 w-5"
            aria-hidden="true"
          />
        </Button>
      </div>

      <p className="mt-2 text-right text-xs text-muted">
        {content.length}/1000
      </p>
    </form>
  );
}
