'use client';

import { useState } from 'react';
import QRCode from 'react-qr-code';
import { supabase } from '@/lib/supabaseClient';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  CheckCircle2,
  Lock,
  Upload,
  Loader2,
  Zap,
  ArrowLeft,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'react-hot-toast';

export interface PackageCheckoutCardProps {
  userId: string;
  userEmail?: string | null;
  planParam: string;
}

export function normalizePlan(planParam: string) {
  const normalized = (planParam || '').trim().toLowerCase();
  if (normalized === 'pro') {
    return { key: 'pro', pkgName: 'Pro Package', price: 499 };
  }
  return { key: 'starter', pkgName: 'Starter Package', price: 199 };
}

export default function PackageCheckoutCard({
  userId,
  userEmail,
  planParam,
}: PackageCheckoutCardProps) {
  const router = useRouter();
  const { pkgName, price } = normalizePlan(planParam);

  const [utrInput, setUtrInput] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const upiUrl = `upi://pay?pa=abnelpradhan7@okaxis&pn=NewarPrime&am=${price}&cu=INR`;

  const handleSubmitPayment = async () => {
    if (utrInput.length !== 12 || isNaN(Number(utrInput))) {
      return toast.error('UTR number must be exactly 12 digits.');
    }

    setIsSubmitting(true);
    let uploadedImageUrl: string | null = null;

    if (receiptFile) {
      const fileExt = receiptFile.name.split('.').pop();
      const fileName = `${userId}-${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('receipts')
        .upload(fileName, receiptFile);

      if (uploadError) {
        setIsSubmitting(false);
        return toast.error('Could not upload image. Please try again.');
      }

      const { data: publicUrlData } = supabase.storage
        .from('receipts')
        .getPublicUrl(fileName);
      uploadedImageUrl = publicUrlData.publicUrl;
    }

    const { error } = await supabase
      .from('profiles')
      .update({
        payment_status: 'pending',
        utr_number: utrInput,
        package_name: pkgName,
        payment_screenshot: uploadedImageUrl,
      })
      .eq('id', userId);

    setIsSubmitting(false);

    if (error) {
      toast.error('Could not submit request. Try again.');
      return;
    }

    toast.success('Payment submitted for verification!');
    router.push('/dashboard');
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#050505] p-4 font-sans relative overflow-hidden py-10">
      <div className="absolute inset-0 pointer-events-none bg-[linear-gradient(to_right,#4f4f4f2e_1px,transparent_1px),linear-gradient(to_bottom,#4f4f4f2e_1px,transparent_1px)] bg-[size:14px_24px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)]" />
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-purple-600/10 rounded-full blur-[150px] pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-blue-600/10 rounded-full blur-[150px] pointer-events-none" />

      <div className="w-full max-w-4xl bg-[#0a0a0a] border border-white/15 rounded-3xl shadow-[0_0_80px_rgba(147,51,234,0.2)] overflow-hidden relative z-10 flex flex-col md:flex-row">
        {/* Left: Plan Summary + QR */}
        <div className="flex-1 bg-gradient-to-br from-[#120b29] via-[#090910] to-black p-8 flex flex-col items-center justify-center relative border-b md:border-b-0 md:border-r border-white/10">
          <Link
            href="/dashboard"
            className="self-start inline-flex items-center gap-1.5 text-xs font-bold text-gray-400 hover:text-white mb-6 transition-colors"
          >
            <ArrowLeft size={14} /> Back to Dashboard
          </Link>

          <div className="text-center mb-6">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/20 border border-purple-500/30 text-purple-300 text-[10px] font-black uppercase tracking-widest mb-3">
              <ShieldCheck size={12} /> Logged-In Checkout
            </span>
            <h2 className="text-2xl md:text-3xl font-black text-white tracking-tight">
              {pkgName}
            </h2>
            {userEmail && (
              <p className="text-xs text-gray-400 mt-1 truncate max-w-[260px]">
                Account: <span className="text-gray-200 font-medium">{userEmail}</span>
              </p>
            )}
            <div className="inline-block mt-3 px-5 py-1.5 bg-white/5 border border-white/10 rounded-full text-gray-300 text-sm font-medium">
              Pay exactly:{' '}
              <span className="text-white font-black tracking-wider text-lg">
                ₹{price}
              </span>
            </div>
          </div>

          <div className="relative group mb-6">
            <div className="absolute -inset-1.5 bg-gradient-to-r from-purple-600 to-blue-600 rounded-3xl blur-md opacity-30 group-hover:opacity-60 transition duration-500" />
            <div className="relative bg-white p-4 rounded-3xl shadow-2xl">
              <QRCode
                value={upiUrl}
                size={160}
                style={{ height: 'auto', maxWidth: '100%', width: '100%' }}
                viewBox="0 0 256 256"
              />
            </div>
          </div>

          <div className="w-full max-w-xs mb-4 block md:hidden">
            <a
              href={upiUrl}
              className="w-full py-3.5 bg-gradient-to-r from-green-500 to-emerald-600 rounded-2xl text-white font-extrabold text-sm text-center shadow-[0_0_20px_rgba(16,185,129,0.3)] flex justify-center items-center gap-2 border border-green-400/50"
            >
              <Zap size={18} className="text-yellow-300 fill-yellow-300" /> Pay with PhonePe / GPay
            </a>
          </div>

          <div className="bg-black/60 border border-white/10 px-6 py-3.5 rounded-2xl text-center w-full max-w-xs hidden md:block">
            <p className="text-[10px] text-gray-500 uppercase tracking-widest mb-1 font-bold">
              Official UPI ID
            </p>
            <p className="font-mono text-purple-400 font-bold tracking-wider select-all text-sm">
              abnelpradhan7@okaxis
            </p>
          </div>
        </div>

        {/* Right: UTR Verification */}
        <div className="flex-[1.15] bg-[#050505] p-8 md:p-10 flex flex-col justify-center">
          <div className="mb-6">
            <h3 className="text-xl font-extrabold text-white mb-2 flex items-center gap-2">
              <CheckCircle2 className="text-green-500" size={24} /> Verify Payment
            </h3>
            <p className="text-sm text-gray-400 leading-relaxed">
              After scanning the QR or paying via UPI, enter your 12-digit UTR number below to activate your{' '}
              <span className="text-white font-semibold">{pkgName}</span>.
            </p>
          </div>

          <div className="space-y-5">
            <div>
              <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                12-Digit UTR / Ref No. <span className="text-red-500">*</span>
              </label>
              <div className="relative group">
                <Lock
                  className="absolute left-4 top-4 text-gray-500 group-focus-within:text-purple-500 transition-colors"
                  size={20}
                />
                <input
                  type="text"
                  maxLength={12}
                  placeholder="e.g. 312345678901"
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value.replace(/\D/g, ''))}
                  className="w-full bg-black border border-white/10 rounded-2xl py-4 pl-12 pr-4 text-white font-mono text-lg focus:border-purple-500 outline-none transition-all placeholder:text-gray-700 placeholder:font-sans"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                Payment Screenshot{' '}
                <span className="text-gray-600 font-normal normal-case">
                  (Recommended)
                </span>
              </label>
              <label
                className={`relative block w-full rounded-2xl p-5 text-center transition-all cursor-pointer ${
                  receiptFile
                    ? 'bg-green-500/10 border-2 border-green-500/50'
                    : 'bg-white/[0.02] border-2 border-dashed border-white/10 hover:border-purple-500/50'
                }`}
              >
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      setReceiptFile(e.target.files[0]);
                    }
                  }}
                />
                {receiptFile ? (
                  <div className="flex flex-col items-center justify-center">
                    <CheckCircle2 className="text-green-400 mb-2" size={24} />
                    <span className="text-sm text-green-400 font-bold truncate max-w-[220px]">
                      {receiptFile.name}
                    </span>
                    <span className="text-xs text-green-600/80 mt-1 uppercase">
                      Click to replace
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center">
                    <Upload className="text-gray-400 mb-2" size={22} />
                    <span className="text-sm font-bold text-gray-300">
                      Upload Receipt
                    </span>
                    <span className="text-xs text-gray-600 mt-1">
                      JPG, PNG (Max 5MB)
                    </span>
                  </div>
                )}
              </label>
            </div>

            <button
              type="button"
              onClick={handleSubmitPayment}
              disabled={isSubmitting || utrInput.length !== 12}
              className="w-full py-4 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white font-extrabold rounded-2xl shadow-[0_0_30px_rgba(147,51,234,0.3)] disabled:opacity-50 disabled:cursor-not-allowed transition-all flex justify-center items-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="animate-spin" size={20} /> Verifying Details...
                </>
              ) : (
                'Submit Payment'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
