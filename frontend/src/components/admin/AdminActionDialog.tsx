import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';

import Button from '../ui/Button';
import Alert from '../ui/Alert';

import {
  getAdminError,
} from '../../services/admin.service';

interface AdminDialogProps {
  title: string;
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
}

export function AdminDialog({
  title,
  children,
  onClose,
  busy = false,
}: AdminDialogProps) {
  const dialogRef =
    useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;

    dialog?.showModal();

    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();

        if (!busy) {
          onClose();
        }
      }}
      className="m-auto max-h-[85vh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl backdrop:bg-slate-950/50"
    >
      <h2 className="mb-4 text-xl font-bold text-heading">
        {title}
      </h2>

      {children}
    </dialog>
  );
}

export interface AdminAction {
  title: string;
  description: string;
  danger?: boolean;
  run: (reason: string) => Promise<unknown>;
}

interface AdminActionDialogProps {
  action: AdminAction;
  onClose: () => void;
  onSuccess: () => void;
}

export default function AdminActionDialog({
  action,
  onClose,
  onSuccess,
}: AdminActionDialogProps) {
  const [reason, setReason] = useState('');

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState('');

  const submitting = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();

    if (
      submitting.current ||
      reason.trim().length < 3
    ) {
      return;
    }

    submitting.current = true;

    setBusy(true);
    setError('');

    try {
      await action.run(reason.trim());

      onSuccess();
    } catch (error: unknown) {
      setError(getAdminError(error));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <AdminDialog
      title={action.title}
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={submit} className="space-y-4">

        <p className="text-sm text-slate-600">
          {action.description}
        </p>

        {error && (
          <Alert variant="error">{error}</Alert>
        )}

        <div>
          <label
            htmlFor="moderation-reason"
            className="mb-2 block text-sm font-semibold"
          >
            Reason for this action
          </label>

          <textarea
            id="moderation-reason"
            value={reason}
            onChange={(event) =>
              setReason(event.target.value)
            }
            rows={4}
            minLength={3}
            maxLength={1000}
            required
            disabled={busy}
            className="w-full resize-y rounded-lg border border-slate-300 p-3 text-sm"
            placeholder="Enter a clear moderation reason"
          />

          <p className="mt-1 text-right text-xs text-muted">
            {reason.length}/1000
          </p>
        </div>

        <p className="text-xs text-muted">
          The action and reason will be recorded in the
          administrative audit history. Do not include
          passwords or other credentials.
        </p>

        <div className="flex justify-end gap-3">

          <Button
            variant="secondary"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </Button>

          <Button
            type="submit"
            variant={action.danger ? 'danger' : 'primary'}
            isLoading={busy}
            disabled={reason.trim().length < 3}
          >
            Confirm action
          </Button>

        </div>
      </form>
    </AdminDialog>
  );
}
