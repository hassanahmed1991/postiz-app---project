'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import useSWR from 'swr';
import { LogoTextComponent } from '@gitroom/frontend/components/ui/logo-text.component';
import {
  useWorkspaceRequest,
  WorkspaceRequestError,
} from './workspace-request';

export function WorkspaceEntry({ workspace }: { workspace: string }) {
  const request = useWorkspaceRequest();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const path = '/workspaces/' + encodeURIComponent(workspace);
  const {
    data,
    error: workspaceError,
    isLoading,
  } = useSWR(path, (key) => request<{ name: string }>(key), {
    shouldRetryOnError: false,
  });

  return (
    <main className="ocoda-console ocoda-workspace-entry">
      <div className="ocoda-console-card">
        <LogoTextComponent />
        {isLoading && <p role="status">Loading workspace…</p>}
        {workspaceError instanceof WorkspaceRequestError &&
        workspaceError.status === 401 ? (
          <>
            <h1>Sign in to open this workspace</h1>
            <p>Use the account invited to this workspace.</p>
            <Link
              href={
                '/auth/login?returnUrl=' + encodeURIComponent('/w/' + workspace)
              }
            >
              Sign in to Ocoda
            </Link>
          </>
        ) : (
          workspaceError && <p role="alert">{workspaceError.message}</p>
        )}
        {data && (
          <>
            <h1>{data.name}</h1>
            <button
              className="ocoda-console-primary"
              disabled={opening}
              onClick={async () => {
                setOpening(true);
                setError('');
                try {
                  await request(path + '/open', 'POST');
                  window.location.assign('/launches');
                } catch (failure) {
                  setOpening(false);
                  setError(
                    failure instanceof Error
                      ? failure.message
                      : 'Could not open this workspace.'
                  );
                }
              }}
            >
              Open workspace
            </button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </main>
  );
}

export function WorkspaceInvitation() {
  const request = useWorkspaceRequest();
  const [token, setToken] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{
    workspace: string;
    signIn: boolean;
  } | null>(null);

  useEffect(() => {
    const fragment = window.location.hash.slice(1);
    setToken(/^[a-f0-9]{64}$/.test(fragment) ? fragment : '');
  }, []);

  async function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const password = new FormData(event.currentTarget).get('password');
      setResult(
        await request('/workspaces/accept-owner-invitation', 'POST', {
          token,
          ...(password ? { password } : {}),
        })
      );
      window.history.replaceState(null, '', window.location.pathname);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Could not accept this invitation.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="ocoda-console ocoda-workspace-entry">
      <div className="ocoda-console-card">
        <LogoTextComponent />
        <h1>Workspace invitation</h1>
        {result ? (
          <>
            <p>Your workspace access is ready.</p>
            <Link
              href={
                result.signIn
                  ? '/auth/login?returnUrl=' +
                    encodeURIComponent('/w/' + result.workspace)
                  : '/w/' + result.workspace
              }
            >
              {result.signIn ? 'Sign in to Ocoda' : 'Open workspace'}
            </Link>
          </>
        ) : token === undefined ? (
          <p>Loading invitation…</p>
        ) : !token ? (
          <p role="alert">
            Open the full invitation link from your administrator.
          </p>
        ) : (
          <>
            <p>
              If you already have an Ocoda account,{' '}
              <Link href="/auth/login" target="_blank" rel="noreferrer">
                sign in
              </Link>{' '}
              in a new tab and return here. New owners can set a password below.
            </p>
            <form className="ocoda-console-form" onSubmit={accept}>
              <label>
                Password for a new account
                <input
                  name="password"
                  type="password"
                  minLength={12}
                  maxLength={72}
                  autoComplete="new-password"
                />
              </label>
              <button className="ocoda-console-primary" disabled={busy}>
                Accept invitation
              </button>
            </form>
          </>
        )}
        {error && (
          <p className="ocoda-console-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
