import { createFileRoute } from '@tanstack/react-router';
import { validateSuspensionsSearch } from '@/features/members/search';
import { MembersPage } from '@/pages/members/MembersPage';

export const Route = createFileRoute('/_admin/members')({
  validateSearch: validateSuspensionsSearch,
  component: MembersPage,
});
