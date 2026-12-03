'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import PackageCheckoutCard from '@/components/PackageCheckoutCard';

function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const plan = searchParams.get('plan') || 'starter';

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<{ id: string; email?: string } | null>(null);

  useEffect(() => {
    let isMounted = true;
    const checkAuth = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!isMounted) return;
      if (!user) {
        router.replace(`/register?plan=${encodeURIComponent(plan)}`);
        return;
      }
      setUser({ id: user.id, email: user.email });
      setLoading(false);
    };
    checkAuth();
    return () => {
      isMounted = false;
    };
  }, [plan, router]);

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-[#050505] text-white flex items-center justify-center">
        <Loader2 className="animate-spin text-purple-500" size={32} />
      </div>
    );
  }

  return (
    <PackageCheckoutCard
      userId={user.id}
      userEmail={user.email}
      planParam={plan}
    />
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#050505] text-white flex items-center justify-center">
          <Loader2 className="animate-spin text-purple-500" size={32} />
        </div>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}
