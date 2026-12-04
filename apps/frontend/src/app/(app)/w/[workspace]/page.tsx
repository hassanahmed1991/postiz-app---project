import type { Metadata } from 'next';
import { WorkspaceEntry } from '@gitroom/frontend/components/workspaces/workspace-entry';

export const metadata: Metadata = { title: 'Open Workspace' };

export default async function WorkspacePage({
  params,
}: {
  params: Promise<{ workspace: string }>;
}) {
  const { workspace } = await params;
  return <WorkspaceEntry workspace={workspace} />;
}
