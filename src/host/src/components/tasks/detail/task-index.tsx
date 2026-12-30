'use client';

import { useEffect, useState } from 'react';
import { Pager } from '@cdk/pager';
import { useVisibleRead } from '@cdk/visible-read';
import { button as action } from '@cdk/styles';
import { RefreshCw } from 'lucide-react';
import { uiAuthHeaders } from '@/lib/client-auth';
import type { TaskIndexPage } from '@/lib/task-search-index';

export function TaskIndex({taskId}: {taskId: string}) {
  return <IndexPage key={taskId} taskId={taskId} />;
}

function IndexPage({taskId}: {taskId: string}) {
  const [page, setPage] = useState(1);
  const url = '/api/v1/search/task-index?' + new URLSearchParams({task_id: taskId, page: String(page)});
  const { data: snapshot, loading, failed, refresh } = useVisibleRead<TaskIndexPage>(url, async signal => {
    const headers = uiAuthHeaders();
    const response = await fetch(url, {signal, headers, cache: 'no-store', redirect: 'error'});
    if (!response.ok) throw Error();
    const data: TaskIndexPage = await response.json();
    if (data.taskId !== taskId || data.page !== page || !Array.isArray(data.rows)) throw Error();
    return { data, current() {
      const now = uiAuthHeaders();
      return !!headers['X-PCP-CSRF'] && headers['X-PCP-CSRF'] === now['X-PCP-CSRF'] &&
        headers.Authorization === now.Authorization;
    } };
  });
  const reset = page > 1 && snapshot?.rows.length === 0;
  useEffect(() => {
    if (reset) setPage(1);
  }, [reset]);
  const data = reset ? undefined : snapshot;

  return <section aria-label="Task search index" className="min-w-0 space-y-3 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span role="status" className="text-xs text-slate-600 dark:text-slate-300">
        {data ? <>{data.total.toLocaleString()} visible {data.total === 1 ? 'session' : 'sessions'} · Checked {new Date(data.checkedAt).toLocaleTimeString()}</>
          : failed ? 'Could not load the task index. Check your access and try again.' : 'Checking the search index…'}
      </span>
      <button type="button" className={action} disabled={loading || reset} onClick={refresh}>
        <RefreshCw aria-hidden size={14} /> Refresh
      </button>
    </div>
    {data && (data.total === 0 ? <p>No linked sessions are visible for this task.</p> : <>
      {data.state !== 'available' && <p className="rounded-md bg-slate-100 p-3 dark:bg-slate-800">
        {data.state === 'unconfigured' ? 'OpenSearch is not configured.' : 'OpenSearch coverage is unavailable.'} Showing the core catalog.
      </p>}
      <ul className="divide-y divide-slate-200 dark:divide-slate-700">
        {data.rows.map(({id, title, messages, indexed}) => <li key={id} className="space-y-1.5 py-3">
          <a className="font-medium text-primary-700 underline-offset-2 hover:underline dark:text-primary-300 [overflow-wrap:anywhere]"
            href={'/dashboard?session=' + encodeURIComponent(id)}>{title || id}</a>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums text-slate-600 dark:text-slate-300">
            <span>{messages.toLocaleString()} core messages</span>
            {indexed ? <>
              <span>{indexed.messages.toLocaleString()} indexed</span>
              <span>{indexed.passages.toLocaleString()} vector passages</span>
              <span>{indexed.ready ? 'Semantic processing complete' : 'Semantic processing pending'}</span>
              {indexed.messages !== messages && <span className="font-medium text-amber-800 dark:text-amber-300">Counts differ</span>}
            </> : data.state === 'available' && <span>No index entry</span>}
          </div>
        </li>)}
      </ul>
      <Pager label="Search index" compact={false} page={page} total={data.total} limit={data.pageSize} change={setPage} />
    </>)}
  </section>;
}
