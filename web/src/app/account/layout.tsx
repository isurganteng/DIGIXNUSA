import type { Metadata } from 'next';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: 'Akun Pengunjung',
};

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return children;
}
