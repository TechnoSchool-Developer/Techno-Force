import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Techno School — Field Workforce Command Center',
  description: 'Techno School Education Redefined — Field Sales Workforce Live Radar & Monitoring Platform',
  icons: {
    icon: '/favicon.ico',
    shortcut: '/favicon.ico',
    apple: '/favicon.ico',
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
