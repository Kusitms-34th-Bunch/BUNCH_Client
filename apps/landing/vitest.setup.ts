import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// next/font는 Next.js 빌드에서만 동작
vi.mock('next/font/local', () => ({ default: () => ({ className: 'font' }) }));
