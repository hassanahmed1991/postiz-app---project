import type { Metadata } from 'next';
import { WorkspaceAdmin } from '@gitroom/frontend/components/workspaces/workspace-admin';

export const metadata: Metadata = { title: 'Workspace Administration' };

export default function AdminPage() {
  return <WorkspaceAdmin />;
}
