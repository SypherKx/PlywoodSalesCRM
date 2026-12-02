import type { Metadata } from 'next';
import './globals.css';
import { COPY } from '@/lib/copy';

export const metadata: Metadata = {
  title: COPY.appName,
  description: 'Field sales, site follow-ups, architects, orders & fuel CRM',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-[#F1F3F5] text-[#171A1F] flex flex-col">
        {children}
      </body>
    </html>
  );
}
