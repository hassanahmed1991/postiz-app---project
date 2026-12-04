import type { Metadata } from 'next';
import { WorkspaceInvitation } from '@gitroom/frontend/components/workspaces/workspace-entry';

export const metadata: Metadata = {
  title: 'Workspace Invitation',
  referrer: 'no-referrer',
};

export default function WorkspaceInvitationPage() {
  return <WorkspaceInvitation />;
}
