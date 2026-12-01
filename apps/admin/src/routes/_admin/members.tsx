import { createFileRoute } from '@tanstack/react-router';
import { validateMembersSearch } from '@/features/members/search';
import { MembersPage } from '@/pages/members/MembersPage';

export const Route = createFileRoute('/_admin/members')({
  validateSearch: validateMembersSearch,
  component: MembersPage,
});
