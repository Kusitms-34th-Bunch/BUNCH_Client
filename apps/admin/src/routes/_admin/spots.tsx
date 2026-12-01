import { createFileRoute } from '@tanstack/react-router';
import { SpotsPage } from '@/pages/spots/SpotsPage';

export const Route = createFileRoute('/_admin/spots')({
  component: SpotsPage,
});
