import { createFileRoute } from '@tanstack/react-router';
import { validateSpotsSearch } from '@/features/spots/search';
import { SpotsPage } from '@/pages/spots/SpotsPage';

export const Route = createFileRoute('/_admin/spots')({
  validateSearch: validateSpotsSearch,
  component: SpotsPage,
});
