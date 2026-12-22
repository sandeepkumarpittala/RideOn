import {
  useEffect,
  useState,
  type ReactNode,
  type FormEvent,
} from 'react';

import {
  ChevronLeft,
  ChevronRight,
  Search,
} from 'lucide-react';

import Button from '../ui/Button';
import Alert from '../ui/Alert';
import Spinner from '../ui/Spinner';

import {
  getAdminError,
} from '../../services/admin.service';

import type {
  AdminList,
  AdminLoader,
  AdminQuery,
} from '../../types/admin.types';

interface AdminTableProps<T> {
  token: string;
  load: AdminLoader<T>;
  columns: string[];
  renderRow: (item: T) => ReactNode;
  revision: number;
  searchable?: boolean;

  filter?: {
    key: string;
    label: string;
    values: string[];
  };
}

interface RequestState<T> {
  key: string;
  data?: AdminList<T>;
  error?: string;
}

export default function AdminTable<
  T extends { _id: string }
>({
  token,
  load,
  columns,
  renderRow,
  revision,
  searchable = false,
  filter,
}: AdminTableProps<T>) {
  const [page, setPage] = useState(1);

  const [filterValue, setFilterValue] =
    useState('');

  const [draft, setDraft] = useState('');

  const [search, setSearch] = useState('');

  const [result, setResult] =
    useState<RequestState<T> | null>(null);

  const [retry, setRetry] = useState(0);

  const filterKey = filter?.key;

  const requestKey = JSON.stringify([
    page,
    filterValue,
    search,
    revision,
    retry,
  ]);

  useEffect(() => {
    const controller = new AbortController();

    const params: AdminQuery = {
      page,
      limit: 10,
    };

    if (search) {
      params.search = search;
    }

    if (filterKey && filterValue) {
      params[filterKey] = filterValue;
    }

    void load(token, params, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setResult({
            key: requestKey,
            data,
          });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setResult({
            key: requestKey,
            error: getAdminError(error),
          });
        }
      });

    return () => controller.abort();
  }, [
    token,
    load,
    page,
    filterKey,
    filterValue,
    search,
    requestKey,
  ]);

  const current =
    result?.key === requestKey ? result : null;

  const data = current?.data;

  function submitSearch(event: FormEvent) {
    event.preventDefault();

    setPage(1);
    setSearch(draft.trim());
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">

      {(searchable || filter) && (
        <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4">

          {searchable && (
            <form
              onSubmit={submitSearch}
              className="flex flex-1 flex-wrap gap-2"
            >
              <input
                value={draft}
                onChange={(event) =>
                  setDraft(event.target.value)
                }
                maxLength={100}
                placeholder="Search name or email"
                aria-label="Search users"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />

              <Button type="submit" size="sm">
                <Search className="h-4 w-4" />
                Search
              </Button>
            </form>
          )}

          {filter && (
            <select
              aria-label={filter.label}
              value={filterValue}
              onChange={(event) => {
                setFilterValue(event.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">
                {filter.label}
              </option>

              {filter.values.map((value) => (
                <option key={value} value={value}>
                  {value.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          )}

        </div>
      )}

      {!current && (
        <div className="flex min-h-48 items-center justify-center">
          <Spinner size="lg" />
        </div>
      )}

      {current?.error && (
        <div className="space-y-3 p-5">
          <Alert variant="error">
            {current.error}
          </Alert>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setRetry((value) => value + 1)}
          >
            Try again
          </Button>
        </div>
      )}

      {data && (
        <>
          <div className="overflow-x-auto">

            <table className="w-full text-left text-sm">

              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  {columns.map((column) => (
                    <th
                      key={column}
                      scope="col"
                      className="whitespace-nowrap px-4 py-4"
                    >
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">

                {data.items.map((item) => (
                  <tr
                    key={item._id}
                    className="hover:bg-slate-50"
                  >
                    {renderRow(item)}
                  </tr>
                ))}

                {data.items.length === 0 && (
                  <tr>
                    <td
                      colSpan={columns.length}
                      className="px-6 py-12 text-center text-muted"
                    >
                      No records found.
                    </td>
                  </tr>
                )}

              </tbody>
            </table>

          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 p-4">

            <p className="text-sm text-muted">
              {data.pagination.total} records
            </p>

            <div className="flex items-center gap-3">

              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                aria-label="Previous page"
                onClick={() =>
                  setPage((value) => value - 1)
                }
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>

              <span className="text-sm">
                Page {page} of{' '}
                {Math.max(1, data.pagination.totalPages)}
              </span>

              <Button
                variant="secondary"
                size="sm"
                disabled={!data.pagination.hasMore}
                aria-label="Next page"
                onClick={() =>
                  setPage((value) => value + 1)
                }
              >
                <ChevronRight className="h-4 w-4" />
              </Button>

            </div>
          </div>

        </>
      )}

    </div>
  );
}
