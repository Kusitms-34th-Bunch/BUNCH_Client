import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { spoqaHanSansNeo } from './fonts/spoqaHanSansNeo';
import './globals.css';

export const metadata: Metadata = {
  title: 'BUNCH',
  description: '함께한 순간이 모이는 곳',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body
        className={`${spoqaHanSansNeo.className} bg-surface-inversed-strong text-text-inversed scheme-dark`}
      >
        {children}
      </body>
    </html>
  );
}
