'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Lock } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';

interface TrialExpiredLockScreenProps {
  onLogout?: () => void | Promise<void>;
}

export default function TrialExpiredLockScreen({
  onLogout,
}: TrialExpiredLockScreenProps) {
  const router = useRouter();

  const handleLogoutClick = async () => {
    if (onLogout) {
      await onLogout();
      return;
    }
    await supabase.auth.signOut();
    router.push('/login');
  };

  return (
    <div className="min-h-screen bg-black flex flex-col items-center justify-center p-6 text-center relative overflow-hidden">
      <div className="relative z-50 pointer-events-auto flex flex-col items-center max-w-md w-full">
        <div className="p-4 bg-purple-600/20 text-purple-400 rounded-full mb-6 border border-purple-500/20">
          <Lock size={48} />
        </div>
        <h1 className="text-3xl md:text-4xl font-bold text-white mb-3">
          Your 2-Month Free Trial Has Expired
        </h1>
        <p className="text-gray-400 max-w-md mb-8 text-sm">
          To continue generating affiliate commissions, accessing training courses,
          and unlocking your dashboard, please upgrade to a permanent tier.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 w-full max-w-md justify-center relative z-50 pointer-events-auto">
          <Link
            href="/register?plan=basic"
            className="flex-1 py-3.5 bg-gray-800 hover:bg-gray-700 text-white font-bold rounded-xl border border-gray-700 transition-all shadow-lg active:scale-95 text-center relative z-50 pointer-events-auto"
          >
            Starter (₹199)
          </Link>
          <Link
            href="/register?plan=pro"
            className="flex-1 py-3.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white font-bold rounded-xl shadow-[0_10px_20px_rgba(168,85,247,0.2)] transition-all active:scale-95 text-center relative z-50 pointer-events-auto"
          >
            Upgrade to Pro (₹499)
          </Link>
        </div>

        <button
          onClick={handleLogoutClick}
          className="mt-8 text-xs text-gray-500 hover:text-gray-300 underline transition-colors relative z-50 pointer-events-auto"
        >
          Logout
        </button>
      </div>
    </div>
  );
}
