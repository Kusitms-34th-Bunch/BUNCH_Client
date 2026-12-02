import { createFileRoute } from '@tanstack/react-router';
import { validateReportsSearch } from '@/features/reports/search';
import { ReportsPage } from '@/pages/reports/ReportsPage';

export const Route = createFileRoute('/_admin/reports')({
  validateSearch: validateReportsSearch,
  component: ReportsPage,
});
