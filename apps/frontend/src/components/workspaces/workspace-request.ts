'use client';

import { useCallback } from 'react';
import { useVariables } from '@gitroom/react/helpers/variable.context';

export class WorkspaceRequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function useWorkspaceRequest() {
  const { backendUrl } = useVariables();
  return useCallback(
    async <T>(path: string, method = 'GET', body?: object): Promise<T> => {
      const response = await fetch(backendUrl + path, {
        method,
        credentials: 'include',
        cache: 'no-store',
        ...(body
          ? {
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body),
            }
          : {}),
      });
      if (!response.ok) {
        const raw = await response.text();
        let message: unknown = raw;
        try {
          message = JSON.parse(raw).message;
        } catch {
          // Some existing API errors are plain text.
        }
        throw new WorkspaceRequestError(
          response.status,
          Array.isArray(message)
            ? message.join('. ')
            : (typeof message === 'string' && message.length < 400
                ? message
                : '') || 'The workspace request failed.'
        );
      }
      return response.json() as Promise<T>;
    },
    [backendUrl]
  );
}
