import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Techno School — Field Workforce Command Center',
  description: 'Techno School Education Redefined — Field Sales Workforce Live Radar & Monitoring Platform',
  icons: {
    icon: '/icon.png?v=3',
    shortcut: '/favicon.ico?v=3',
    apple: '/icon.png?v=3',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-[#F5F8F7] text-[#0F2926] antialiased">{children}</body>
    </html>
  );
}
