'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { UserRound } from 'lucide-react';
import { useVisitorAuth } from '@/lib/visitor-auth';

export function AccountLink() {
  const { user } = useVisitorAuth();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Keep the server and first client render identical to avoid hydration mismatch.
  if (!mounted) {
    return (
      <Link href="/account/login" className="btn btn-outline btn-sm header-account">
        <UserRound size={15} />
        Masuk
      </Link>
    );
  }

  return (
    <Link href={user ? '/account' : '/account/login'} className="btn btn-outline btn-sm header-account">
      <UserRound size={15} />
      {user ? (user.fullName?.split(' ')[0] ?? 'Akun') : 'Masuk'}
    </Link>
  );
}
