import { createFileRoute } from '@tanstack/react-router';
import { MembersPage } from '@/pages/members/MembersPage';

export const Route = createFileRoute('/_admin/members')({
  component: MembersPage,
});
