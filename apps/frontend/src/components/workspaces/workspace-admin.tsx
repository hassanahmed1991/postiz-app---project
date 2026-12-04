'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { LogoTextComponent } from '@gitroom/frontend/components/ui/logo-text.component';
import {
  useWorkspaceRequest,
  WorkspaceRequestError,
} from './workspace-request';

const tiers = ['STANDARD', 'PRO', 'TEAM', 'ULTIMATE'];
const periods = ['MONTHLY', 'YEARLY'];

type Plan = {
  subscriptionTier: string;
  period: string;
  totalChannels: number;
  provider: string;
  deletedAt: string | null;
};
type Workspace = {
  id: string;
  name: string;
  workspaceSlug: string | null;
  suspendedAt: string | null;
  subscription: Plan | null;
  users: { user: { email: string } }[];
  _count: { users: number };
};
type WorkspaceList = {
  workspaces: Workspace[];
  total: number;
  page: number;
  limit: number;
};
type Invitation = { path: string; expiresAt: string };
type Event = {
  id: string;
  action: string;
  createdAt: string;
  organization: { name: string };
  actorId: string;
};

const actions: Record<string, string> = {
  'workspace.created': 'Workspace created',
  'owner.invited': 'Owner invitation issued',
  'owner.accepted': 'Owner invitation accepted',
  'plan.updated': 'Plan updated',
  'workspace.suspended': 'Workspace suspended',
  'workspace.reactivated': 'Workspace reactivated',
};

function PlanFields({ plan }: { plan?: Plan | null }) {
  return (
    <div className="ocoda-console-plan">
      <label>
        Plan
        <select name="tier" defaultValue={plan?.subscriptionTier ?? 'TEAM'}>
          {tiers.map((tier) => (
            <option key={tier}>{tier}</option>
          ))}
        </select>
      </label>
      <label>
        Period
        <select name="period" defaultValue={plan?.period ?? 'MONTHLY'}>
          {periods.map((period) => (
            <option key={period}>{period}</option>
          ))}
        </select>
      </label>
      <label>
        Channel limit
        <input
          name="channelLimit"
          type="number"
          min="1"
          max="10000"
          required
          defaultValue={plan?.totalChannels ?? 5}
        />
      </label>
    </div>
  );
}

function readPlan(data: FormData) {
  return {
    tier: data.get('tier'),
    period: data.get('period'),
    channelLimit: Number(data.get('channelLimit')),
  };
}

export function WorkspaceAdmin() {
  const request = useWorkspaceRequest();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<'detail' | 'create' | 'activity'>('detail');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const {
    data,
    error: listError,
    isLoading,
    mutate,
  } = useSWR(
    '/admin/workspaces?' + new URLSearchParams({ search, page: String(page) }),
    (path) => request<WorkspaceList>(path),
    { shouldRetryOnError: false, revalidateOnFocus: false }
  );
  const {
    data: activity,
    error: activityError,
    isLoading: activityLoading,
  } = useSWR(
    mode === 'activity' ? '/admin/workspaces/activity' : null,
    (path) => request<Event[]>(path),
    { shouldRetryOnError: false }
  );
  const workspace =
    data?.workspaces.find((item) => item.id === selected) ??
    data?.workspaces[0];
  const endpoint = workspace ? '/admin/workspaces/' + workspace.id : '';
  const managed =
    workspace?.subscription &&
    !workspace.subscription.deletedAt &&
    workspace.subscription.provider !== 'manual';
  const inviteUrl = invitation ? window.location.origin + invitation.path : '';

  function resetFeedback() {
    setInvitation(null);
    setError('');
    setNotice('');
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    resetFeedback();
    try {
      await action();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : 'The action failed.'
      );
    } finally {
      setBusy(false);
    }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(async () => {
      const result = await request<{
        workspace: Workspace;
        invitation: Invitation;
      }>('/admin/workspaces', 'POST', {
        ...readPlan(form),
        name: form.get('name'),
        slug: form.get('slug'),
        ownerEmail: form.get('ownerEmail'),
      });
      setSearch('');
      setPage(1);
      setSelected(result.workspace.id);
      setMode('detail');
      setInvitation(result.invitation);
      setNotice(
        'Workspace created. Share the invitation privately with its owner.'
      );
      await mutate();
    });
  }

  return (
    <main className="ocoda-console">
      <header className="ocoda-console-header">
        <LogoTextComponent />
        <nav aria-label="Platform administration">
          <Link href="/launches">Calendar</Link>
          <Link href="/admin/stats">Statistics</Link>
          <Link href="/admin/errors">Error logs</Link>
        </nav>
      </header>
      <div className="ocoda-console-content">
        <div className="ocoda-console-heading">
          <div>
            <h1>Workspaces</h1>
            <p>Manage customer access and manual plans.</p>
          </div>
          {data && (
            <button
              className="ocoda-console-primary"
              onClick={() => {
                resetFeedback();
                setMode('create');
              }}
              disabled={busy}
            >
              New workspace
            </button>
          )}
        </div>
        {isLoading && <p role="status">Loading workspaces…</p>}
        {listError && (
          <p role="alert">
            {listError instanceof WorkspaceRequestError &&
            listError.status === 401 ? (
              <>
                Sign in with your platform administrator account.{' '}
                <Link href="/auth/login?returnUrl=%2Fadmin">Sign in</Link>
              </>
            ) : (
              listError.message
            )}
          </p>
        )}
        {data && (
          <>
            <div className="ocoda-console-toolbar">
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  const values = new FormData(event.currentTarget);
                  setSearch(String(values.get('search')).trim());
                  setPage(1);
                  setSelected(null);
                  resetFeedback();
                  setMode('detail');
                }}
              >
                <label className="sr-only" htmlFor="workspace-search">
                  Find workspaces
                </label>
                <input
                  id="workspace-search"
                  name="search"
                  placeholder="Search by workspace or email"
                />
                <button type="submit" disabled={busy}>
                  Search
                </button>
              </form>
              <button
                onClick={() => {
                  resetFeedback();
                  setMode(mode === 'activity' ? 'detail' : 'activity');
                }}
                disabled={busy}
              >
                {mode === 'activity' ? 'Back to workspaces' : 'Activity log'}
              </button>
            </div>
            {notice && (
              <p className="ocoda-console-status" role="status">
                {notice}
              </p>
            )}
            {error && (
              <p className="ocoda-console-error" role="alert">
                {error}
              </p>
            )}
            {invitation && (
              <div className="ocoda-console-invite">
                <label>
                  Owner invitation link
                  <input
                    readOnly
                    value={inviteUrl}
                    onFocus={(event) => event.target.select()}
                  />
                </label>
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(inviteUrl);
                      setNotice('Invitation copied.');
                    } catch {
                      setNotice('Select the link to copy it manually.');
                    }
                  }}
                >
                  Copy link
                </button>
                <small>
                  Expires {new Date(invitation.expiresAt).toLocaleString()}.
                </small>
              </div>
            )}
            {mode === 'activity' ? (
              <section className="ocoda-console-card">
                <h2>Recent admin activity</h2>
                {activityLoading && <p>Loading activity…</p>}
                {activityError && <p role="alert">{activityError.message}</p>}
                {activity?.length === 0 && (
                  <p>There are no workspace changes yet.</p>
                )}
                <ul className="ocoda-console-events">
                  {activity?.map((event) => (
                    <li key={event.id}>
                      <strong>{actions[event.action] ?? event.action}</strong> ·{' '}
                      {event.organization.name}
                      <time dateTime={event.createdAt}>
                        {new Date(event.createdAt).toLocaleString()}
                      </time>
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              <div className="ocoda-console-grid">
                <section
                  className="ocoda-console-card"
                  aria-label="Customer workspaces"
                >
                  <h2>
                    All workspaces <small>{data.total}</small>
                  </h2>
                  {data.workspaces.length === 0 && <p>No workspaces found.</p>}
                  <ul className="ocoda-console-list">
                    {data.workspaces.map((item) => (
                      <li key={item.id}>
                        <button
                          aria-pressed={
                            mode === 'detail' && workspace?.id === item.id
                          }
                          onClick={() => {
                            resetFeedback();
                            setSelected(item.id);
                            setMode('detail');
                          }}
                          disabled={busy}
                        >
                          <span>
                            <strong>{item.name}</strong>
                            <small>
                              {item.workspaceSlug
                                ? '/' + item.workspaceSlug
                                : item._count.users + ' members'}
                            </small>
                          </span>
                          <span
                            className={
                              item.suspendedAt
                                ? 'ocoda-console-suspended'
                                : 'ocoda-console-active'
                            }
                          >
                            {item.suspendedAt ? 'Suspended' : 'Active'}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {data.total > data.limit && (
                    <div className="ocoda-console-pagination">
                      <button
                        disabled={page <= 1 || busy}
                        onClick={() => setPage(page - 1)}
                      >
                        Previous
                      </button>
                      <span>
                        Page {page} of {Math.ceil(data.total / data.limit)}
                      </span>
                      <button
                        disabled={page * data.limit >= data.total || busy}
                        onClick={() => setPage(page + 1)}
                      >
                        Next
                      </button>
                    </div>
                  )}
                </section>
                {mode === 'create' ? (
                  <section className="ocoda-console-card">
                    <h2>New workspace</h2>
                    <form className="ocoda-console-form" onSubmit={create}>
                      <label>
                        Workspace name
                        <input
                          name="name"
                          minLength={2}
                          maxLength={100}
                          required
                        />
                      </label>
                      <label>
                        Workspace URL slug
                        <input
                          name="slug"
                          placeholder="acme"
                          minLength={2}
                          maxLength={48}
                          required
                        />
                      </label>
                      <label>
                        Owner email
                        <input name="ownerEmail" type="email" required />
                      </label>
                      <PlanFields />
                      <button className="ocoda-console-primary" disabled={busy}>
                        Create workspace
                      </button>
                    </form>
                  </section>
                ) : (
                  workspace && (
                    <section className="ocoda-console-card" key={workspace.id}>
                      <h2>{workspace.name}</h2>
                      <p>
                        {workspace._count.users} members ·{' '}
                        {workspace.suspendedAt ? 'Suspended' : 'Active'}
                      </p>
                      <Link
                        href={'/w/' + (workspace.workspaceSlug ?? workspace.id)}
                      >
                        Workspace link
                      </Link>
                      <h3>Owners</h3>
                      <p>
                        {workspace.users
                          .map((item) => item.user.email)
                          .join(', ') || 'No active owner yet.'}
                      </p>
                      <form
                        className="ocoda-console-inline"
                        onSubmit={(event) => {
                          event.preventDefault();
                          const form = new FormData(event.currentTarget);
                          void run(async () => {
                            setInvitation(
                              await request(
                                endpoint + '/owner-invitations',
                                'POST',
                                { ownerEmail: form.get('ownerEmail') }
                              )
                            );
                            setNotice('Owner invitation ready to share.');
                          });
                        }}
                      >
                        <label>
                          Invite an owner
                          <input
                            name="ownerEmail"
                            type="email"
                            required
                            placeholder="owner@example.com"
                          />
                        </label>
                        <button disabled={busy || !!workspace.suspendedAt}>
                          Generate link
                        </button>
                      </form>
                      <h3>Manual plan</h3>
                      {managed ? (
                        <p>
                          This plan is managed by{' '}
                          {workspace.subscription?.provider}.
                        </p>
                      ) : (
                        <form
                          className="ocoda-console-form"
                          onSubmit={(event) => {
                            event.preventDefault();
                            const plan = readPlan(
                              new FormData(event.currentTarget)
                            );
                            void run(async () => {
                              await request(endpoint + '/plan', 'PATCH', plan);
                              await mutate();
                              setNotice('Plan saved.');
                            });
                          }}
                        >
                          <PlanFields
                            plan={
                              workspace.subscription?.deletedAt
                                ? null
                                : workspace.subscription
                            }
                          />
                          <button disabled={busy}>Save plan</button>
                        </form>
                      )}
                      <h3>Workspace access</h3>
                      <p>
                        {workspace.suspendedAt
                          ? 'Reactivate to restore access.'
                          : 'Suspension blocks workspace access and new publishing attempts.'}
                      </p>
                      <button
                        className={
                          workspace.suspendedAt ? '' : 'ocoda-console-danger'
                        }
                        disabled={busy}
                        onClick={() => {
                          const suspend = !workspace.suspendedAt;
                          if (
                            suspend &&
                            !window.confirm(
                              'Suspend ' +
                                workspace.name +
                                '? Members will lose access.'
                            )
                          )
                            return;
                          void run(async () => {
                            await request(endpoint + '/access', 'PATCH', {
                              suspended: suspend,
                            });
                            await mutate();
                            setNotice(
                              suspend
                                ? 'Workspace suspended.'
                                : 'Workspace reactivated.'
                            );
                          });
                        }}
                      >
                        {workspace.suspendedAt
                          ? 'Reactivate workspace'
                          : 'Suspend workspace'}
                      </button>
                    </section>
                  )
                )}
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
