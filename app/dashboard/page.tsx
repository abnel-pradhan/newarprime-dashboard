'use client';
import QRCode from "react-qr-code";
import { useEffect, useState, useRef } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { useRouter } from 'next/navigation';
import { 
  LogOut, Settings, Wallet, TrendingUp, Users, CreditCard, 
  PlayCircle, Zap, CheckCircle, Clock, Copy, Home, ShieldAlert, 
  Trophy, Menu, X, User, Bell, Gift, AlertCircle, CheckCircle2, Info, 
  ChevronRight, Calendar, Percent, Lock, ShieldBan, Upload, Loader2,
  ShoppingBag, ExternalLink
} from 'lucide-react';
import Link from 'next/link';
import { STORE_URL } from '@/lib/storeConfig';
import { isFreeTrialExpiredProfile } from '@/lib/trialGuard';
import TrialExpiredLockScreen from '@/components/TrialExpiredLockScreen';

export default function Dashboard() {
  // --- STATE MANAGEMENT ---
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  
  // Withdrawal States
  const [withdrawAmount, setWithdrawAmount] = useState(''); 
  const [hasPendingRequest, setHasPendingRequest] = useState(false); 
  const [lifetimeEarnings, setLifetimeEarnings] = useState(0);
  const [referrals, setReferrals] = useState<any[]>([]);
  const [storeOrders, setStoreOrders] = useState<any[]>([]);

  // Notifications & UI
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null); 
  const [isMenuOpen, setIsMenuOpen] = useState(false); 
  const [showWelcomePopup, setShowWelcomePopup] = useState(false);
  const [notification, setNotification] = useState({ show: false, title: '', message: '', type: 'info' });
  const [confirmModal, setConfirmModal] = useState({ show: false, amount: 0, fee: 0, final: 0 });

  // 🌟 MANUAL PAYMENT STATES
  const [paymentModal, setPaymentModal] = useState({ show: false, pkgName: '', price: 0 });
  const [utrInput, setUtrInput] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [isSubmittingUtr, setIsSubmittingUtr] = useState(false);

  const router = useRouter();

  // --- DATA FETCHING ---
  useEffect(() => {
    let isMounted = true; 
    const getData = async () => {
      try {
        const { data: { user }, error } = await supabase.auth.getUser();
        if (!isMounted) return;
        if (error || !user) return router.push('/login');
        
        setUser(user);

        const { data: profileData } = await supabase.from('profiles').select('*').eq('id', user.id).single();

        if (isMounted) setProfile(profileData);

        const accountCreatedAt = profileData?.created_at || user.created_at;
        let notifQuery = supabase
          .from('notifications')
          .select('*')
          .or(`is_global.eq.true,user_id.eq.${user.id}`)
          .order('created_at', { ascending: false })
          .limit(10);

        if (accountCreatedAt) {
          notifQuery = notifQuery.gte('created_at', accountCreatedAt);
        }

        const { data: notifData } = await notifQuery;
        if (isMounted && notifData) {
            const createdAtMs = accountCreatedAt ? new Date(accountCreatedAt).getTime() : 0;
            const visibleNotifs = notifData.filter(
              (n: any) => !createdAtMs || new Date(n.created_at).getTime() >= createdAtMs
            );
            setNotifications(visibleNotifs);

            const lastSeenRaw =
              typeof window !== 'undefined'
                ? localStorage.getItem(`np_notif_last_seen_${user.id}`)
                : null;
            const lastSeenMs = lastSeenRaw ? new Date(lastSeenRaw).getTime() : 0;
            const unread = lastSeenRaw
              ? visibleNotifs.filter((n: any) => new Date(n.created_at).getTime() > lastSeenMs).length
              : visibleNotifs.length;
            setUnreadCount(unread);
        }

        const { data: pendingReq } = await supabase.from('withdrawals').select('id').eq('user_id', user.id).eq('status', 'pending').maybeSingle();
        if (isMounted && pendingReq) setHasPendingRequest(true);

        const { data: myRefs } = await supabase.from('profiles').select('*').eq('referred_by', user.id).order('created_at', { ascending: false });
        if (isMounted) setReferrals(myRefs || []);

        const { data: myStoreOrders, error: storeOrdersError } = await supabase
          .from('store_orders')
          .select('*')
          .eq('referred_by', user.id)
          .order('created_at', { ascending: false });
        if (isMounted && !storeOrdersError) {
          setStoreOrders(myStoreOrders || []);
        }

        const { data: paidWithdrawals } = await supabase.from('withdrawals').select('amount').eq('user_id', user.id).eq('status', 'paid');
        const totalWithdrawn = paidWithdrawals?.reduce((sum, item) => sum + item.amount, 0) || 0;
        
        if (isMounted) {
            setLifetimeEarnings((profileData?.wallet_balance || 0) + totalWithdrawn);
            setLoading(false);
        }
      } catch (err) {
        console.error("Dashboard Loading Error:", err);
        if (isMounted) setLoading(false);
      }
    };

    getData();

    const handleClickOutside = (event: MouseEvent) => {
        if (notifRef.current && !notifRef.current.contains(event.target as Node)) setIsNotifOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => { isMounted = false; document.removeEventListener("mousedown", handleClickOutside); };
  }, [router]);

  useEffect(() => {
    if (!loading && profile?.is_active) {
      const hasSeenPopup = sessionStorage.getItem('hasSeenPopup');
      if (!hasSeenPopup) {
        const timer = setTimeout(() => setShowWelcomePopup(true), 500); 
        return () => clearTimeout(timer);
      }
    }
  }, [loading, profile?.is_active]);

  // --- HELPER FUNCTIONS ---
  // 🌟 NEW: Instantly activates the Free Tier from the dashboard
  const activateFreeTier = async () => {
    const expirationDate = new Date();
    expirationDate.setMonth(expirationDate.getMonth() + 2); // Set 2-month limit

    const { error } = await supabase
      .from('profiles')
      .update({ 
        package_name: 'free', 
        plan_expires_at: expirationDate.toISOString(),
        is_active: true,
        payment_status: 'approved' // Automatically bypasses the pending lock
      })
      .eq('id', user.id);

    if (error) {
      showToast("Error", "Could not activate free tier. Try again.", "error");
    } else {
      showToast("Success", "Free Trial Activated!", "success");
      // Update the local state so the dashboard unlocks instantly without reloading
      setProfile({ 
        ...profile, 
        package_name: 'free', 
        is_active: true, 
        plan_expires_at: expirationDate.toISOString(),
        payment_status: 'approved'
      });
    }
  };

  const getInitials = (name: string) => {
      if (!name) return 'U';
      return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  };

  const handleNotifClick = () => {
    const opening = !isNotifOpen;
    setIsNotifOpen(opening);
    if (opening) {
      setUnreadCount(0);
      if (user?.id && typeof window !== 'undefined') {
        const latestNotifMs = notifications.reduce((max, n) => {
          const ts = new Date(n.created_at).getTime();
          return ts > max ? ts : max;
        }, 0);
        const seenTimestamp = new Date(Math.max(Date.now(), latestNotifMs)).toISOString();
        localStorage.setItem(`np_notif_last_seen_${user.id}`, seenTimestamp);
      }
    }
  };
  const showToast = (title: string, message: string, type: 'success' | 'error' | 'info' = 'info') => {
      setNotification({ show: true, title, message, type });
      if (type === 'success') setTimeout(() => setNotification(prev => ({ ...prev, show: false })), 3000);
  };
  const closeToast = () => setNotification(prev => ({ ...prev, show: false }));
  const closeWelcomePopup = () => { setShowWelcomePopup(false); sessionStorage.setItem('hasSeenPopup', 'true'); };
  const getCommission = (pkg: string) => { if (!pkg) return 0; if (pkg.includes('Pro')) return 300; return 120; };

  const copyLink = () => {
    const code = profile?.referral_code || user?.id;
    const link = `${window.location.origin}/register?ref=${code}`;
    navigator.clipboard.writeText(link);
    showToast("Link Copied!", "Your affiliate link is now in your clipboard.", "success");
  };

  const handleWithdrawClick = () => {
    const amount = parseFloat(withdrawAmount);
    const balance = profile?.wallet_balance || 0;
    
    if (!amount || isNaN(amount)) return showToast("Invalid Amount", "Please enter a valid amount.", "error");
    if (amount < 500) return showToast("Minimum Limit", "Minimum withdrawal is ₹500.", "error");
    if (amount > balance) return showToast("Insufficient Funds", "You do not have enough wallet balance.", "error");
    if (!profile?.payout_upi_id) {
        showToast("Missing Details", "Please add your UPI ID in Settings first.", "error");
        setTimeout(() => router.push('/settings'), 2000);
        return;
    }

    const fee = Math.floor(amount * 0.03); 
    const finalPayout = amount - fee;
    setConfirmModal({ show: true, amount, fee, final: finalPayout });
  };

  const confirmWithdrawal = async () => {
      setConfirmModal(prev => ({ ...prev, show: false }));
      const { error } = await supabase.from('withdrawals').insert([{
        user_id: profile.id, amount: confirmModal.amount, payout_upi: profile.payout_upi_id
      }]);

      if (error) {
          showToast("Error", error.message, "error");
      } else {
          showToast("Request Sent", "Your withdrawal request has been submitted successfully!", "success");
          setHasPendingRequest(true);
          setWithdrawAmount('');
      }
  };

  // --- 🌟 FUNCTIONAL PAYMENT SUBMISSION ---
  const submitPaymentRequest = async () => {
    if (utrInput.length !== 12 || isNaN(Number(utrInput))) {
        return showToast("Invalid UTR", "UTR number must be exactly 12 digits.", "error");
    }
    
    setIsSubmittingUtr(true);
    let uploadedImageUrl = null;

    if (receiptFile) {
        const fileExt = receiptFile.name.split('.').pop();
        const fileName = `${user.id}-${Date.now()}.${fileExt}`;

        const { error: uploadError } = await supabase.storage.from('receipts').upload(fileName, receiptFile);

        if (uploadError) {
            setIsSubmittingUtr(false);
            return showToast("Upload Failed", "Could not upload image. Please try again.", "error");
        }

        const { data: publicUrlData } = supabase.storage.from('receipts').getPublicUrl(fileName);
        uploadedImageUrl = publicUrlData.publicUrl;
    }

    const { error } = await supabase.from('profiles').update({ 
        payment_status: 'pending', 
        utr_number: utrInput, 
        package_name: paymentModal.pkgName,
        payment_screenshot: uploadedImageUrl 
    }).eq('id', user.id);

    setIsSubmittingUtr(false);

    if (error) {
        showToast("Error", "Could not submit request. Try again.", "error");
    } else {
        showToast("Success", "Payment submitted for verification!", "success");
        setPaymentModal({ show: false, pkgName: '', price: 0 });
        setUtrInput('');
        setReceiptFile(null); 
        setProfile({ ...profile, payment_status: 'pending', package_name: paymentModal.pkgName });
    }
  };

  const handleLogout = async () => {
    showToast("Logging out...", "Clearing secure session...", "info");
    setIsMenuOpen(false); 
    await supabase.auth.signOut();
    window.location.href = '/login'; 
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050505] text-white p-6 md:p-10 pb-20">
        <div className="flex justify-between items-center mb-12 border-b border-gray-800 pb-4">
           <div className="w-32 h-8 bg-neutral-900 animate-pulse rounded-full"></div>
           <div className="w-10 h-10 bg-neutral-900 animate-pulse rounded-full"></div>
        </div>
        <div className="w-64 h-10 bg-neutral-900 animate-pulse rounded-xl mb-4"></div>
        <div className="w-48 h-4 bg-neutral-900 animate-pulse rounded-full mb-10"></div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
            <div className="lg:col-span-2 h-48 bg-neutral-900/50 border border-gray-800 rounded-3xl animate-pulse p-6">
                <div className="w-12 h-12 bg-gray-800 rounded-xl mb-4"></div>
                <div className="w-32 h-8 bg-gray-800 rounded-lg"></div>
            </div>
            <div className="h-48 bg-neutral-900/50 border border-gray-800 rounded-3xl animate-pulse"></div>
            <div className="h-48 bg-neutral-900/50 border border-gray-800 rounded-3xl animate-pulse"></div>
        </div>
        <div className="h-64 bg-neutral-900/50 border border-gray-800 rounded-3xl animate-pulse"></div>
      </div>
    );
  }

  const isApproved = profile?.is_active || profile?.payment_status === 'approved';
  const isPending = profile?.payment_status === 'pending';
  const isRejected = profile?.payment_status === 'rejected';
  const isBanned = profile?.payment_status === 'banned' || profile?.rejection_count >= 3;

  // --- 🌟 NEW: Check if free trial is expired ---
  const isFreeTrialExpired = isFreeTrialExpiredProfile(profile);

  if (isBanned) {
      return (
          <div className="min-h-screen bg-black flex flex-col items-center justify-center p-6 text-center">
              <ShieldBan size={80} className="text-red-500 mb-6 animate-pulse" />
              <h1 className="text-4xl font-bold text-white mb-4">Account Suspended</h1>
              <p className="text-gray-400 max-w-md mb-8">Your account has been permanently restricted due to multiple invalid payment submissions. If you believe this is an error, contact support.</p>
              <button onClick={handleLogout} className="px-8 py-3 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl shadow-lg shadow-red-900/20">Logout</button>
          </div>
      );
  }

  // --- 🌟 NEW: Free Trial Expired UI Lock Screen ---
  if (isFreeTrialExpired) {
    return <TrialExpiredLockScreen onLogout={handleLogout} />;
  }

  return (
    <div className="min-h-screen bg-black text-white font-sans selection:bg-purple-500 selection:text-white relative overflow-x-hidden pb-24 md:pb-0">
      
      {/* 1. WELCOME POPUP */}
      {showWelcomePopup && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center px-4">
            <div className="absolute inset-0 bg-black/80 backdrop-blur-sm animate-fade-in" onClick={closeWelcomePopup}></div>
            <div className="bg-neutral-900 border border-purple-500/50 p-6 rounded-3xl max-w-sm w-full relative z-10 shadow-[0_0_50px_rgba(168,85,247,0.2)] animate-scale-up">
                <button onClick={closeWelcomePopup} className="absolute top-4 right-4 text-gray-400 hover:text-white"><X size={20}/></button>
                <div className="flex justify-center mb-6"><div className="p-4 bg-purple-600/20 rounded-full text-purple-400 border border-purple-500/20 animate-bounce"><Gift size={32} /></div></div>
                <h3 className="text-2xl font-bold text-center mb-2 text-white">Welcome to <span className="text-purple-500">NewarPrime</span></h3>
                <p className="text-gray-400 text-center text-sm mb-8">🚀 <strong>Special Offer:</strong> Refer 5 friends this week and get <strong>up to 40% cashback</strong>!</p>
                <button onClick={closeWelcomePopup} className="w-full py-3.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white font-bold rounded-xl shadow-lg">Start Earning</button>
            </div>
        </div>
      )}

      {/* 2. NOTIFICATION POPUP */}
      {notification.show && (
        <div className="fixed top-6 right-6 z-[110] animate-slide-in-right">
            <div className={`flex items-start gap-4 p-4 rounded-2xl border backdrop-blur-xl shadow-2xl max-w-sm ${notification.type === 'error' ? 'bg-red-900/40 border-red-500/50' : notification.type === 'success' ? 'bg-green-900/40 border-green-500/50' : 'bg-neutral-800/80 border-gray-700'}`}>
                <div className={`p-2 rounded-full ${notification.type === 'error' ? 'bg-red-500/20 text-red-400' : notification.type === 'success' ? 'bg-green-500/20 text-green-400' : 'bg-blue-500/20 text-blue-400'}`}>
                    {notification.type === 'error' ? <AlertCircle size={20}/> : notification.type === 'success' ? <CheckCircle2 size={20}/> : <Info size={20}/>}
                </div>
                <div>
                    <h4 className={`font-bold ${notification.type === 'error' ? 'text-red-400' : notification.type === 'success' ? 'text-green-400' : 'text-white'}`}>{notification.title}</h4>
                    <p className="text-sm text-gray-300 mt-1">{notification.message}</p>
                </div>
                <button onClick={closeToast} className="text-gray-400 hover:text-white"><X size={16}/></button>
            </div>
        </div>
      )}

      {/* 3. WITHDRAWAL CONFIRMATION MODAL */}
      {confirmModal.show && (
         <div className="fixed inset-0 z-[100] flex items-center justify-center px-4">
            <div className="absolute inset-0 bg-black/80 backdrop-blur-sm animate-fade-in" onClick={() => setConfirmModal(prev => ({...prev, show: false}))}></div>
            <div className="bg-neutral-900 border border-gray-700 p-6 rounded-3xl max-w-sm w-full relative z-10 shadow-2xl animate-scale-up">
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2"><Wallet className="text-green-500"/> Confirm Withdrawal</h3>
                <div className="space-y-3 bg-black/40 p-4 rounded-xl border border-gray-800 mb-6">
                    <div className="flex justify-between text-gray-400 text-sm"><span>Requested Amount</span><span className="text-white">₹{confirmModal.amount}</span></div>
                    <div className="flex justify-between text-gray-400 text-sm"><span>Gateway Fee (3%)</span><span className="text-red-400">- ₹{confirmModal.fee}</span></div>
                    <div className="h-px bg-gray-700 my-2"></div>
                    <div className="flex justify-between font-bold text-lg"><span>You Receive</span><span className="text-green-400">₹{confirmModal.final}</span></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <button onClick={() => setConfirmModal(prev => ({...prev, show: false}))} className="py-3 bg-gray-800 hover:bg-gray-700 rounded-xl font-bold transition-colors">Cancel</button>
                    <button onClick={confirmWithdrawal} className="py-3 bg-green-600 hover:bg-green-500 text-white rounded-xl font-bold transition-colors shadow-lg shadow-green-900/20">Confirm</button>
                </div>
            </div>
         </div>
      )}

      {/* 🌟 4. THE PREMIUM PAYMENT MODAL (UPDATED FOR MOBILE & DESKTOP) */}
      {paymentModal.show && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
          <div className="absolute inset-0 bg-black/80 backdrop-blur-xl animate-fade-in" onClick={() => setPaymentModal({ show: false, pkgName: '', price: 0 })}></div>
          
          <div className="relative w-full max-w-4xl bg-[#0a0a0a] rounded-[2rem] border border-white/10 shadow-[0_0_80px_rgba(147,51,234,0.15)] flex flex-col md:flex-row overflow-hidden animate-scale-up max-h-[95vh] md:max-h-[85vh] overflow-y-auto md:overflow-y-hidden">
              
              <button onClick={() => setPaymentModal({ show: false, pkgName: '', price: 0 })} className="absolute top-4 right-4 z-50 text-gray-400 hover:text-white bg-black/50 hover:bg-black p-2 rounded-full backdrop-blur-md transition-all border border-white/10">
                  <X size={20}/>
              </button>

              <div className="flex-1 bg-gradient-to-br from-purple-900/20 via-[#0a0a0a] to-blue-900/20 p-8 md:p-10 flex flex-col items-center justify-center relative border-b md:border-b-0 md:border-r border-white/5">
                  <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-purple-500 to-blue-500 opacity-50"></div>
                  <div className="absolute -top-20 -left-20 w-48 h-48 bg-purple-500/20 rounded-full blur-[80px]"></div>

                  <div className="text-center mb-8 relative z-10">
                      <span className="text-purple-400 font-bold tracking-widest text-xs uppercase mb-2 block">Secure Checkout</span>
                      <h3 className="text-2xl md:text-3xl font-extrabold text-white mb-1">{paymentModal.pkgName}</h3>
                      <div className="inline-block mt-2 px-5 py-1.5 bg-white/5 border border-white/10 rounded-full text-gray-300 text-sm font-medium shadow-inner">
                          Pay exactly: <span className="text-white font-black tracking-wider text-lg">₹{paymentModal.price}</span>
                      </div>
                  </div>

                  {/* 💻 & 📱 EVERYWHERE: QR Code Pedestal */}
                  <div className="relative group z-10 mb-6">
                      <div className="absolute -inset-1.5 bg-gradient-to-r from-purple-600 to-blue-600 rounded-3xl blur-md opacity-30 group-hover:opacity-60 transition duration-1000 group-hover:duration-300"></div>
                      <div className="relative bg-white p-4 md:p-5 rounded-3xl shadow-2xl transform transition-transform duration-300 group-hover:scale-105">
                          <QRCode 
                              value={`upi://pay?pa=abnelpradhan7@okaxis&pn=NewarPrime&am=${paymentModal.price}&cu=INR`} 
                              size={160}
                              style={{ height: "auto", maxWidth: "100%", width: "100%" }}
                              viewBox={`0 0 256 256`}
                          />
                      </div>
                  </div>

                  {/* 📱 MOBILE ONLY: Direct Pay Button */}
                  <div className="w-full max-w-xs z-10 mb-6 block md:hidden">
                      <a 
                          href={`upi://pay?pa=abnelpradhan7@okaxis&pn=NewarPrime&am=${paymentModal.price}&cu=INR`}
                          className="w-full py-3.5 bg-gradient-to-r from-green-500 to-emerald-600 rounded-2xl text-white font-extrabold text-sm text-center shadow-[0_0_20px_rgba(16,185,129,0.3)] active:scale-95 transition-transform flex justify-center items-center gap-2 border border-green-400/50"
                      >
                          <Zap size={18} className="text-yellow-300 fill-yellow-300" /> Pay with PhonePe / GPay
                      </a>
                      <div className="mt-3 p-3 bg-red-500/10 border border-red-500/20 rounded-xl">
                          <p className="text-[10px] text-red-400 text-center leading-tight font-medium">
                              ⚠️ <strong>CRITICAL:</strong> After paying, you MUST return to this screen and enter your 12-Digit UTR below.
                          </p>
                      </div>
                  </div>

                  <div className="bg-black/60 border border-white/10 px-6 py-4 rounded-2xl text-center w-full max-w-xs backdrop-blur-md z-10 shadow-lg hidden md:block">
                      <p className="text-xs text-gray-500 uppercase tracking-widest mb-1 font-bold">Official UPI ID</p>
                      <p className="font-mono text-purple-400 font-bold tracking-wider select-all text-sm">abnelpradhan7@okaxis</p>
                  </div>
              </div>

              <div className="flex-[1.2] bg-[#050505] p-8 md:p-12 flex flex-col justify-center relative">
                  <div className="mb-8">
                      <h4 className="text-xl font-extrabold text-white mb-2 flex items-center gap-2">
                          <CheckCircle2 className="text-green-500" size={24}/> Verify Payment
                      </h4>
                      <p className="text-sm text-gray-400 leading-relaxed">After scanning the QR, enter your transaction details below to activate your account instantly.</p>
                  </div>

                  <div className="space-y-6">
                      <div>
                          <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">12-Digit UTR / Ref No. <span className="text-red-500">*</span></label>
                          <div className="relative group">
                              <Lock className="absolute left-4 top-4 text-gray-500 group-focus-within:text-purple-500 transition-colors" size={20}/>
                              <input 
                                  type="text" 
                                  maxLength={12} 
                                  placeholder="e.g. 312345678901" 
                                  value={utrInput} 
                                  onChange={(e) => setUtrInput(e.target.value.replace(/\D/g, ''))} 
                                  className="w-full bg-black border border-white/10 rounded-2xl py-4 pl-12 pr-4 text-white font-mono text-lg focus:border-purple-500 focus:bg-white/[0.02] shadow-inner outline-none transition-all placeholder:text-gray-700 placeholder:font-sans" 
                              />
                          </div>
                      </div>
                      
                      <div>
                           <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Payment Screenshot <span className="text-gray-600 font-normal normal-case tracking-normal">(Recommended)</span></label>
                           <label className={`relative block w-full rounded-2xl p-6 text-center transition-all duration-300 cursor-pointer overflow-hidden group ${receiptFile ? 'bg-green-500/10 border-2 border-green-500/50 hover:border-green-400 shadow-[0_0_15px_rgba(34,197,94,0.1)]' : 'bg-white/[0.02] border-2 border-dashed border-white/10 hover:border-purple-500/50 hover:bg-white/[0.05]'}`}>
                               <input 
                                  type="file" 
                                  accept="image/*" 
                                  className="hidden" 
                                  onChange={(e) => {
                                      if (e.target.files && e.target.files[0]) setReceiptFile(e.target.files[0]);
                                  }} 
                               />
                               {receiptFile ? (
                                   <div className="flex flex-col items-center justify-center animate-fade-in">
                                       <div className="p-3 bg-green-500/20 rounded-full mb-3 shadow-[0_0_20px_rgba(34,197,94,0.3)]">
                                           <CheckCircle2 className="text-green-400" size={28}/>
                                       </div>
                                       <span className="text-sm text-green-400 font-bold truncate max-w-[200px]">{receiptFile.name}</span>
                                       <span className="text-xs text-green-600/70 mt-1 font-medium tracking-wide uppercase">Click to replace</span>
                                   </div>
                               ) : (
                                   <div className="flex flex-col items-center justify-center">
                                       <div className="p-3 bg-white/5 rounded-full mb-3 group-hover:scale-110 group-hover:bg-purple-500/20 transition-all duration-300">
                                           <Upload className="text-gray-400 group-hover:text-purple-400" size={24}/>
                                       </div>
                                       <span className="text-sm font-bold text-gray-300">Upload Receipt</span>
                                       <span className="text-xs text-gray-600 mt-1">JPG, PNG (Max 5MB)</span>
                                   </div>
                               )}
                           </label>
                      </div>

                      <button 
                          onClick={submitPaymentRequest} 
                          disabled={isSubmittingUtr || utrInput.length !== 12} 
                          className="w-full py-4 mt-2 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white font-extrabold tracking-wide rounded-2xl shadow-[0_0_30px_rgba(147,51,234,0.3)] disabled:opacity-50 disabled:shadow-none disabled:cursor-not-allowed transition-all flex justify-center items-center gap-2 hover:scale-[1.02] active:scale-[0.98]"
                      >
                          {isSubmittingUtr ? (
                              <><Loader2 className="animate-spin" size={22}/> Verifying Details...</>
                          ) : (
                              <>Submit Payment</>
                          )}
                      </button>
                      
                      <div className="flex items-center justify-center gap-4 mt-6 opacity-60">
                          <div className="flex items-center gap-1.5 text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                              <Lock size={12} /> 256-Bit Encrypted
                          </div>
                          <div className="w-1 h-1 rounded-full bg-gray-700"></div>
                          <div className="flex items-center gap-1.5 text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                              <ShieldAlert size={12} /> Verified by Admin
                          </div>
                      </div>
                  </div>
              </div>
          </div>
        </div>
      )}

      {/* 5. THE SIDEBAR DRAWER */}
      {isMenuOpen && (
        <div className="fixed inset-0 z-[100]">
            <div className="absolute inset-0 bg-black/80 backdrop-blur-sm animate-fade-in" onClick={() => setIsMenuOpen(false)}></div>
            <div className="absolute top-0 right-0 h-full w-full max-w-[300px] bg-[#0a0a0a] border-l border-gray-800 shadow-[0_0_50px_rgba(0,0,0,0.8)] flex flex-col animate-slide-in-right">
                <div className="p-6 border-b border-gray-800 flex justify-between items-center shrink-0">
                    <span className="text-gray-400 font-bold tracking-widest text-sm uppercase">Menu</span>
                    <button onClick={() => setIsMenuOpen(false)} className="p-2 bg-neutral-900 rounded-full text-white hover:bg-neutral-800 transition-colors"><X size={20} /></button>
                </div>
                <div className="p-6 pb-2 shrink-0">
                    <div className="flex items-center gap-4 mb-6">
                         {profile?.avatar_url ? (
                            <img 
                                src={profile.avatar_url} 
                                alt="Profile" 
                                onError={(e) => {
                                    e.currentTarget.onerror = null;
                                    e.currentTarget.outerHTML = `<div class="w-12 h-12 rounded-full border border-purple-500 shadow-lg shadow-purple-900/20 bg-gradient-to-br from-purple-600 to-blue-600 flex items-center justify-center text-sm font-extrabold text-white tracking-widest select-none">${getInitials(profile?.full_name)}</div>`;
                                }}
                                className="w-12 h-12 rounded-full border border-purple-500 shadow-lg shadow-purple-900/20 object-cover bg-neutral-900" 
                            />
                         ) : (
                            <div className="w-12 h-12 rounded-full border border-purple-500 shadow-lg shadow-purple-900/20 bg-gradient-to-br from-purple-600 to-blue-600 flex items-center justify-center text-sm font-extrabold text-white tracking-widest select-none">
                                {getInitials(profile?.full_name)}
                            </div>
                         )}
                         <div>
                              <p className="font-bold text-white text-lg">{profile?.full_name?.split(' ')[0] || 'User'}</p>
                              <p className="text-xs text-purple-400 font-mono bg-purple-900/20 px-2 py-0.5 rounded border border-purple-500/20">ID: {profile?.referral_code || '---'}</p>
                          </div>
                    </div>
                </div>
                <div className="flex-1 overflow-y-auto px-4 space-y-2 overscroll-contain">
                     {profile?.role === 'admin' && (
                        <Link href="/admin" onClick={() => setIsMenuOpen(false)} className="flex items-center justify-between p-4 rounded-xl bg-red-900/10 text-red-400 border border-red-500/10 hover:bg-red-900/20 transition-all group">
                           <span className="flex items-center gap-3"><ShieldAlert size={20} /> Admin Panel</span>
                           <ChevronRight size={16} className="opacity-50 group-hover:translate-x-1 transition-transform"/>
                        </Link>
                     )}
                     <Link href="/leaderboard" onClick={() => setIsMenuOpen(false)} className="flex items-center justify-between p-4 rounded-xl hover:bg-neutral-900 text-gray-300 hover:text-yellow-400 transition-all group">
                          <span className="flex items-center gap-3"><Trophy size={20} /> Leaderboard</span>
                          <ChevronRight size={16} className="opacity-50 group-hover:translate-x-1 transition-transform"/>
                     </Link>
                     <Link href="/profile" onClick={() => setIsMenuOpen(false)} className="flex items-center justify-between p-4 rounded-xl hover:bg-neutral-900 text-gray-300 hover:text-white transition-all group">
                          <span className="flex items-center gap-3"><User size={20} /> My Profile</span>
                          <ChevronRight size={16} className="opacity-50 group-hover:translate-x-1 transition-transform"/>
                     </Link>
                     <Link href="/settings" onClick={() => setIsMenuOpen(false)} className="flex items-center justify-between p-4 rounded-xl hover:bg-neutral-900 text-gray-300 hover:text-white transition-all group">
                          <span className="flex items-center gap-3"><Settings size={20} /> Settings</span>
                          <ChevronRight size={16} className="opacity-50 group-hover:translate-x-1 transition-transform"/>
                     </Link>
                     <div className="h-px bg-gray-800 my-2"></div>
                     <Link href="/" onClick={() => setIsMenuOpen(false)} className="flex items-center justify-between p-4 rounded-xl hover:bg-neutral-900 text-gray-400 hover:text-white transition-all group">
                          <span className="flex items-center gap-3"><Home size={20} /> Back to Website</span>
                     </Link>
                     <div className="h-4"></div>
                </div>
                <div className="p-4 border-t border-gray-800 shrink-0 pb-28 md:pb-4 bg-[#0a0a0a]">
                    <button onClick={handleLogout} className="w-full flex items-center justify-center gap-2 p-4 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold transition-all shadow-lg shadow-red-900/20">
                        <LogOut size={20} /> Logout
                    </button>
                    <p className="text-center text-[10px] text-gray-600 mt-4">v1.2.0 • NewarPrime Secure</p>
                </div>
            </div>
        </div>
      )}

      {/* --- NAVBAR --- */}
      <nav className="border-b border-gray-800 bg-black/60 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 py-4 flex justify-between items-center relative">
          <Link href="/" className="flex items-center gap-3 hover:opacity-80 transition-opacity">
             <img src="/logo.png" alt="Logo" className="w-9 h-9 rounded-full border border-gray-700" />
             <span className="font-bold text-xl bg-gradient-to-r from-purple-500 to-blue-500 text-transparent bg-clip-text">NewarPrime</span>
          </Link>
          <div className="flex items-center gap-4">
              <div className="relative" ref={notifRef}>
                  <button onClick={handleNotifClick} className="p-2 text-gray-400 hover:text-white cursor-pointer transition-colors relative">
                      <Bell size={20} />
                      {unreadCount > 0 && <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full animate-pulse border border-black"></span>}
                  </button>
                  {isNotifOpen && (
                      <div className="absolute top-12 right-[-60px] md:right-0 w-80 bg-[#0f0f0f] border border-gray-800 rounded-2xl shadow-2xl overflow-hidden animate-scale-up origin-top-right">
                          <div className="p-3 border-b border-gray-800 bg-neutral-900/50 flex justify-between items-center">
                              <span className="text-sm font-bold text-gray-300">Notifications</span><span className="text-xs text-gray-500">Recent Updates</span>
                          </div>
                          <div className="max-h-64 overflow-y-auto">
                              {notifications.length === 0 ? (
                                  <div className="p-6 text-center text-gray-500 text-sm">No new notifications</div>
                              ) : (
                                  notifications.map((notif) => {
                                      const rawLink = notif.link?.trim();
                                      const safeHref = rawLink
                                          ? /^https?:\/\//i.test(rawLink)
                                              ? rawLink
                                              : `https://${rawLink}`
                                          : null;

                                      return (
                                          <div key={notif.id} className="p-4 border-b border-gray-800/50 hover:bg-white/5 transition-colors flex gap-3">
                                              <div className={`mt-1 min-w-[30px] h-[30px] rounded-full flex items-center justify-center ${notif.type === 'offer' ? 'bg-green-900/30 text-green-400' : notif.type === 'event' ? 'bg-purple-900/30 text-purple-400' : notif.type === 'alert' ? 'bg-red-900/30 text-red-400' : 'bg-blue-900/30 text-blue-400'}`}>
                                                  {notif.type === 'offer' ? <Percent size={14}/> : notif.type === 'event' ? <Calendar size={14}/> : notif.type === 'alert' ? <AlertCircle size={14}/> : <Info size={14}/>}
                                              </div>
                                              <div>
                                                  <h5 className="text-sm font-bold text-gray-200 leading-tight">{notif.title}</h5>
                                                  <p className="text-xs text-gray-400 mt-1 leading-relaxed">{notif.message}</p>
                                                  {safeHref && (
                                                      <a
                                                          href={safeHref}
                                                          target="_blank"
                                                          rel="noopener noreferrer"
                                                          className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600/20 hover:bg-purple-600/35 border border-purple-500/30 text-purple-300 hover:text-white text-[11px] font-bold transition-colors"
                                                      >
                                                          Open Link <ExternalLink size={11} />
                                                      </a>
                                                  )}
                                                  <span className="text-[10px] text-gray-600 mt-2 block">{new Date(notif.created_at).toLocaleDateString()}</span>
                                              </div>
                                          </div>
                                      );
                                  })
                              )}
                          </div>
                      </div>
                  )}
              </div>
             <button onClick={() => setIsMenuOpen(true)} className="flex items-center gap-3 px-4 py-2 bg-neutral-900 hover:bg-neutral-800 border border-gray-800 rounded-full transition-all">
                 <span className="hidden md:block text-sm font-bold text-gray-300">Menu</span>
                 <Menu size={20} className="text-white"/>
             </button>
          </div>
        </div>
      </nav>

     {/* 🌟 TRUST BANNERS */}
      {isPending && (
          <div className="bg-yellow-500/10 border-b border-yellow-500/20 text-yellow-500 px-6 py-3 text-sm text-center flex items-center justify-center gap-2 font-medium">
              <Clock size={16} className="animate-spin-slow" /> Your payment of ₹{profile?.package_name?.includes('Pro') ? '499' : '199'} (UTR: {profile?.utr_number}) is currently under review. Access will unlock shortly.
          </div>
      )}

      {isRejected && (
          <div className="bg-red-500/10 border-b border-red-500/20 text-red-400 px-6 py-4 text-sm text-center flex flex-col md:flex-row items-center justify-center gap-3 font-medium">
              <AlertCircle size={20} className="shrink-0" /> 
              <span>
                  <strong>Sorry, your transaction ID or screenshot doesn't match.</strong> You have <strong>{3 - (profile?.rejection_count || 0)}</strong> chance(s) left before your account is permanently banned. If you have any queries, mail us at <u>support@newarprime.in</u>
              </span>
          </div>
      )}
      
      {/* --- MAIN CONTENT --- */}
      <main className="max-w-7xl mx-auto px-6 py-10">
        <div className="mb-10">
            <h1 className="text-3xl md:text-4xl font-bold mb-2">Welcome back, <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-400">{profile?.full_name?.split(' ')[0] || 'Earner'}</span>! 👋</h1>
            <p className="text-gray-400">Here is your performance overview for today.</p>
        </div>

        {/* ACTIVATION SECTION */}
        {(!isApproved && !isPending) && (
              <>
              <div className="mb-8 p-6 md:p-8 rounded-3xl bg-white/[0.03] backdrop-blur-xl border border-purple-500/30 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-2xl">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/20 border border-purple-500/30 text-purple-300 text-[10px] font-black uppercase tracking-widest mb-2">
                    <Zap size={12} className="text-yellow-400" /> Action Required
                  </span>
                  <h2 className="text-2xl font-bold text-white">Activate Your Package</h2>
                  <p className="text-sm text-gray-400 mt-1">
                    Choose a package below to unlock your affiliate dashboard, courses, and Prime Store commissions.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto shrink-0">
                  <button
                    onClick={() => setPaymentModal({ show: true, pkgName: 'Starter Package', price: 199 })}
                    className="px-6 py-3 bg-gray-800 hover:bg-purple-600 text-white font-bold text-sm rounded-xl border border-gray-700 transition-all shadow-lg active:scale-95"
                  >
                    Pay Starter (₹199)
                  </button>
                  <button
                    onClick={() => setPaymentModal({ show: true, pkgName: 'Pro Package', price: 499 })}
                    className="px-6 py-3 bg-white hover:bg-gray-200 text-black font-extrabold text-sm rounded-xl transition-all shadow-lg active:scale-95"
                  >
                    Pay Pro (₹499)
                  </button>
                </div>
              </div>

              {/* ✨ PREMIUM UI PRICING CARDS - NOW 3 COLUMNS */}
                 <div className="grid md:grid-cols-3 gap-10 md:gap-6 max-w-6xl mx-auto items-stretch">
                     
                     {/* 🌟 FREE PACKAGE (NEW) */}
                     <div className="p-6 md:p-8 rounded-[2rem] bg-neutral-900/40 backdrop-blur-xl border border-gray-800 hover:border-gray-500/50 transition-all flex flex-col group h-full relative overflow-hidden">
                       <div className="absolute top-0 right-0 w-32 h-32 bg-gray-800/20 rounded-full blur-3xl -z-10 transition-colors"></div>
                       <h3 className="text-xl md:text-2xl font-bold text-gray-200 mb-2">Free Trial</h3>
                       
                       <div className="mb-6 mt-4 border-b border-gray-800 pb-6 flex flex-col items-start">
                           <div className="flex items-center gap-3 mb-1">
                               <span className="px-3 py-1 bg-gray-500/10 border border-gray-500/30 text-gray-400 text-[10px] font-black uppercase tracking-widest rounded-full">2 Months</span>
                           </div>
                           <div className="flex items-baseline gap-1 mt-2">
                               <span className="text-5xl font-black tracking-tighter text-white drop-shadow-md leading-none">₹0</span>
                           </div>
                       </div>
                       
                       <ul className="text-sm text-gray-400 mb-6 space-y-3 flex-1">
                           <li className="flex gap-2 items-center"><CheckCircle size={16} className="text-gray-500"/> Dashboard Access</li>
                           <li className="flex gap-2 items-center"><CheckCircle size={16} className="text-gray-500"/> 50% Delayed Commission</li>
                           <li className="flex gap-2 items-center text-gray-600"><CheckCircle size={16} className="text-gray-700"/> No Pro Courses</li>
                       </ul>
                       <button onClick={activateFreeTier} className="w-full py-3.5 bg-gray-800 hover:bg-gray-700 text-white font-bold rounded-xl transition-all shadow-lg active:scale-95">Start for Free</button>
                     </div>

                     {/* 🌟 STARTER PACKAGE */}
                     <div className="p-6 md:p-8 rounded-[2rem] bg-neutral-900/40 backdrop-blur-xl border border-gray-800 hover:border-purple-500/50 transition-all flex flex-col group h-full relative overflow-hidden mt-4 md:mt-0 md:-translate-y-2">
                       <div className="absolute top-0 right-0 w-32 h-32 bg-gray-800/20 rounded-full blur-3xl -z-10 group-hover:bg-purple-900/20 transition-colors"></div>
                       <h3 className="text-xl md:text-2xl font-bold text-gray-200 mb-2">NewarPrime Starter</h3>
                       
                       <div className="mb-6 mt-4 border-b border-gray-800 pb-6 flex flex-col items-start">
                           <div className="flex items-center gap-3 mb-1">
                               <span className="text-lg font-bold text-gray-500 line-through decoration-red-500/50 decoration-2">₹219</span>
                               <span className="px-3 py-1 bg-purple-500/10 border border-purple-500/30 text-purple-400 text-[10px] font-black uppercase tracking-widest rounded-full shadow-[0_0_10px_rgba(168,85,247,0.2)]">Save ₹20</span>
                           </div>
                           <div className="flex items-baseline gap-1 mt-2">
                               <span className="text-5xl font-black tracking-tighter text-white animate-price-starter drop-shadow-md leading-none">₹199</span>
                           </div>
                       </div>
                       
                        <ul className="text-sm text-gray-400 mb-6 space-y-3 flex-1">
                            <li className="flex gap-2 items-center"><CheckCircle size={16} className="text-green-500"/> Basic Affiliate Access</li>
                            <li className="flex gap-2 items-center"><CheckCircle size={16} className="text-green-500"/> 60% Commission</li>
                            <li className="flex gap-2 items-center"><CheckCircle size={16} className="text-green-500"/> 3% Prime Store Merch Commission</li>
                        </ul>
                       <button onClick={() => setPaymentModal({ show: true, pkgName: 'Starter Package', price: 199 })} className="w-full py-3.5 bg-gray-700 group-hover:bg-purple-600 text-white font-bold rounded-xl transition-all shadow-lg active:scale-95">Select Starter</button>
                     </div>

                     {/* 🌟 PRO PACKAGE */}
                     <div className="p-6 md:p-8 rounded-[2rem] bg-gradient-to-b from-purple-900/30 to-neutral-900/80 border border-purple-500/50 relative flex flex-col h-full overflow-hidden mt-4 md:mt-0 md:-translate-y-6">
                       <div className="absolute top-0 right-0 w-48 h-48 bg-purple-600/20 rounded-full blur-[80px] -z-10"></div>
                       <div className="absolute top-0 right-0 bg-gradient-to-l from-purple-600 to-pink-600 text-white text-[10px] md:text-xs font-black px-4 py-1.5 rounded-bl-xl shadow-lg uppercase tracking-widest">Popular</div>
                       
                       <h3 className="text-xl md:text-2xl font-bold text-white mb-2 mt-4 md:mt-0 flex items-center gap-2">NewarPrime Pro <Zap className="text-yellow-400" size={20}/></h3>
                       
                       <div className="mb-6 mt-4 border-b border-white/10 pb-6 flex flex-col items-start">
                           <div className="flex items-center gap-3 mb-1">
                               <span className="text-lg font-bold text-purple-300/50 line-through decoration-red-400/70 decoration-2">₹549</span>
                               <span className="px-3 py-1 bg-yellow-500/20 border border-yellow-500/40 text-yellow-300 text-[10px] font-black uppercase tracking-widest rounded-full shadow-[0_0_15px_rgba(234,179,8,0.3)] animate-pulse">Launch Offer</span>
                           </div>
                           <div className="flex items-baseline gap-1 mt-2">
                               <span className="text-5xl font-black tracking-tighter text-white animate-price-pro drop-shadow-xl leading-none">₹499</span>
                           </div>
                       </div>
                       
                        <ul className="text-sm text-gray-300 mb-6 space-y-3 flex-1">
                            <li className="flex gap-2 items-center"><CheckCircle size={16} className="text-yellow-400"/> Flat ₹300 Commission</li>
                            <li className="flex gap-2 items-center"><CheckCircle size={16} className="text-yellow-400"/> 6% Prime Store Merch Commission</li>
                            <li className="flex gap-2 items-center"><CheckCircle size={16} className="text-yellow-400"/> Premium Video Courses</li>
                            <li className="flex gap-2 items-center"><CheckCircle size={16} className="text-yellow-400"/> Priority Support</li>
                        </ul>
                       <button onClick={() => setPaymentModal({ show: true, pkgName: 'Pro Package', price: 499 })} className="w-full py-3.5 bg-white text-black font-extrabold rounded-xl hover:bg-gray-200 transition-all shadow-[0_10px_20px_rgba(255,255,255,0.2)] active:scale-95">Upgrade to Pro</button>
                     </div>
                 </div>
                 </>
            )}

        {/* 🌟 THE TEASER DASHBOARD */}
        {(isApproved || isPending) && (
            <div className={`transition-all duration-500`}>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
                    <div className="lg:col-span-2 p-6 rounded-3xl bg-neutral-900/50 border border-gray-800 relative group">
                        <div className="flex justify-between items-start mb-6">
                            <div className="flex items-center gap-3">
                                <div className="p-3 bg-green-500/20 rounded-xl"><Wallet className="text-green-500" size={24} /></div>
                                <div>
                                    <p className="text-gray-400 text-xs uppercase font-bold">Wallet Balance</p>
                                    <h3 className="text-3xl font-bold">₹{(profile?.wallet_balance || 0).toFixed(2)}</h3>
                                </div>
                            </div>
                        </div>
                        {isPending ? (
                            <div className="bg-black/80 backdrop-blur-sm rounded-xl p-6 border border-gray-800 flex flex-col items-center justify-center text-center">
                                <Lock className="text-gray-500 mb-2" size={24} />
                                <p className="text-sm text-gray-400">Withdrawals locked until account verification.</p>
                            </div>
                        ) : (
                            <div className="bg-black/40 rounded-xl p-4 border border-gray-800/50">
                                {hasPendingRequest ? (
                                    <div className="p-3 bg-yellow-900/20 border border-yellow-700/50 rounded-lg text-yellow-500 text-sm text-center flex items-center justify-center gap-2">
                                        <Clock size={16} className="animate-pulse"/> Withdrawal Processing...
                                    </div>
                                ) : (
                                    <div className="flex gap-3">
                                        <div className="relative flex-1">
                                            <span className="absolute left-3 top-3 text-gray-500">₹</span>
                                            <input type="number" placeholder="Enter Amount" value={withdrawAmount} onChange={(e) => setWithdrawAmount(e.target.value)} className="w-full bg-neutral-900 border border-gray-700 rounded-lg py-2.5 pl-8 pr-3 text-white focus:border-green-500 outline-none text-sm transition-all"/>
                                        </div>
                                        <button onClick={handleWithdrawClick} className="px-6 py-2.5 bg-green-600 hover:bg-green-500 text-white font-bold rounded-lg text-sm transition-colors shadow-lg">Withdraw</button>
                                    </div>
                                )}
                                <p className="text-[10px] text-gray-500 mt-2 text-center md:text-left">* Minimum withdrawal ₹500. 3% Gateway Fee applies.</p>
                                {!profile?.payout_upi_id && <Link href="/settings" className="text-xs text-red-400 hover:underline mt-2 block text-center md:text-left">⚠ Add UPI/Bank Details in Settings</Link>}
                            </div>
                        )}
                    </div>

                    <div className="p-6 rounded-3xl bg-neutral-900/50 border border-gray-800 hover:border-blue-500/50 transition-all group relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-4 opacity-10"><TrendingUp size={64} className="text-blue-500" /></div>
                        <div className="p-3 bg-blue-500/20 rounded-xl w-fit mb-4 text-blue-400"><TrendingUp size={24} /></div>
                        <p className="text-gray-400 text-sm font-bold uppercase tracking-wider">Total Earned</p>
                        <h3 className="text-3xl font-bold text-white mt-1">₹{lifetimeEarnings.toFixed(2)}</h3>
                        <p className="text-xs text-gray-500 mt-2">Lifetime Income</p>
                    </div>

                    <div className="p-6 rounded-3xl bg-neutral-900/50 border border-gray-800 hover:border-purple-500/50 transition-all group relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-4 opacity-10"><Users size={64} className="text-purple-500" /></div>
                        <div className="p-3 bg-purple-500/20 rounded-xl w-fit mb-4 text-purple-400"><Users size={24} /></div>
                        <p className="text-gray-400 text-sm font-bold uppercase tracking-wider">Total Referrals</p>
                        <h3 className="text-3xl font-bold text-white mt-1">{referrals.length}</h3>
                        <p className="text-xs text-purple-400 mt-2">Active Team Members</p>
                    </div>
                </div>

                <div className="p-8 rounded-3xl bg-gradient-to-r from-purple-900/40 to-blue-900/40 border border-purple-500/30 mb-12 relative overflow-hidden">
                    {isPending && (
                        <div className="absolute inset-0 bg-black/70 backdrop-blur-md z-20 flex flex-col items-center justify-center text-center px-4">
                            <Lock className="text-yellow-400 mb-3" size={32} />
                            <h4 className="text-lg font-bold text-white mb-1">Referral Link Locked</h4>
                            <p className="text-sm text-gray-300">Your link will be generated the moment your payment is approved.</p>
                        </div>
                    )}
                    <div className={`relative z-10 ${isPending ? 'opacity-30 blur-sm' : ''}`}>
                        <div className="absolute -top-20 -right-20 w-64 h-64 bg-purple-500/20 rounded-full blur-3xl pointer-events-none"></div>
                        <div className="flex flex-col md:flex-row justify-between items-center gap-6 relative z-10">
                            <div>
                                <h3 className="text-xl font-bold mb-1 text-white flex items-center gap-2"><Zap size={20} className="text-yellow-400"/> Your Affiliate Link</h3>
                                <p className="text-purple-200 text-sm">Share this link to earn commission on every active referral.</p>
                            </div>
                            <div className="flex gap-3 w-full md:w-auto">
                                <div className="bg-black/50 border border-gray-600 rounded-xl p-3 px-4 text-gray-300 font-mono text-sm truncate flex-1 md:w-80 flex items-center">
                                    {profile ? `${typeof window !== 'undefined' ? window.location.origin : ''}/register?ref=${profile.referral_code || user?.id}` : 'Loading...'}
                                </div>
                                <button onClick={copyLink} className="bg-white text-black hover:bg-gray-200 px-6 py-3 rounded-xl font-bold text-sm transition-all shadow-lg flex items-center gap-2">
                                    <Copy size={16} /> Copy
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* 🌟 PRIME STORE MERCH AFFILIATE CARD */}
                {(() => {
                    const pkg = (profile?.package_name || '').toLowerCase();
                    const isVerified = isApproved && !isPending && !isFreeTrialExpired;
                    const isPro = isVerified && pkg.includes('pro');
                    const isStarter = isVerified && pkg.includes('starter');
                    const isActiveFreeTrial = isVerified && pkg === 'free';

                    return (
                        <div className="p-6 md:p-8 rounded-3xl bg-white/[0.03] backdrop-blur-xl border border-white/10 mb-12 relative overflow-hidden shadow-2xl">
                            <div className="absolute -top-24 -right-24 w-64 h-64 bg-purple-600/15 rounded-full blur-3xl pointer-events-none"></div>
                            {isPending || !isApproved || isFreeTrialExpired ? (
                                <div className="flex flex-col items-center justify-center text-center py-4 relative z-10">
                                    <div className="p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-full text-yellow-400 mb-3">
                                        <Lock size={24} />
                                    </div>
                                    <h3 className="text-lg font-bold text-white mb-1">Prime Store Affiliate Locked</h3>
                                    <p className="text-sm text-gray-300 max-w-lg">
                                        Your up to 10% merch commission unlocks once your payment is approved.
                                    </p>
                                </div>
                            ) : (
                                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 relative z-10">
                                    <div className="space-y-2">
                                        <div className="flex flex-wrap items-center gap-3">
                                            <div className="p-2.5 bg-purple-500/20 border border-purple-500/30 rounded-xl text-purple-300">
                                                <ShoppingBag size={20} />
                                            </div>
                                            <h3 className="text-xl font-bold text-white tracking-tight">Prime Store Merch Affiliate</h3>
                                            {isPro ? (
                                                <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
                                                    6% Commission Active
                                                </span>
                                            ) : isStarter ? (
                                                <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-purple-500/15 border border-purple-500/40 text-purple-300">
                                                    3% Commission Active
                                                </span>
                                            ) : isActiveFreeTrial ? (
                                                <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-blue-500/15 border border-blue-500/40 text-blue-300">
                                                    1% Commission Active
                                                </span>
                                            ) : (
                                                <span className="px-3 py-1 rounded-full text-xs font-bold bg-gray-800/80 border border-gray-700 text-gray-300">
                                                    0% Store Commission
                                                </span>
                                            )}
                                        </div>

                                        {isPro ? (
                                            <p className="text-sm text-gray-300">
                                                Share official Prime Store merch and earn 6% commission on every delivered order.
                                            </p>
                                        ) : isStarter ? (
                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-300">
                                                <span>Earn 3% commission on every delivered Prime Store order.</span>
                                                <button
                                                    type="button"
                                                    onClick={() => setPaymentModal({ show: true, pkgName: 'Pro Package', price: 499 })}
                                                    className="text-xs font-bold text-yellow-400 hover:text-yellow-300 underline underline-offset-4 transition-colors"
                                                >
                                                    Upgrade to Pro for 6% →
                                                </button>
                                            </div>
                                        ) : isActiveFreeTrial ? (
                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-300">
                                                <span>Earn 1% commission on every delivered Prime Store order.</span>
                                                <button
                                                    type="button"
                                                    onClick={() => setPaymentModal({ show: true, pkgName: 'Starter Package', price: 199 })}
                                                    className="text-xs font-bold text-purple-300 hover:text-purple-200 underline underline-offset-4 transition-colors"
                                                >
                                                    Upgrade to Starter (3%) or Pro (6%) →
                                                </button>
                                            </div>
                                        ) : (
                                            <p className="text-sm text-gray-400">
                                                Upgrade to Starter (3%) or Pro (6%) to unlock affiliate links on Prime Store merch.
                                            </p>
                                        )}
                                    </div>

                                    <div className="w-full md:w-auto shrink-0">
                                        {isPro || isStarter || isActiveFreeTrial ? (
                                            <a
                                                href={STORE_URL}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-white text-black hover:bg-gray-200 font-extrabold text-sm rounded-xl transition-all shadow-lg active:scale-95"
                                            >
                                                Open Prime Store &amp; Share <ExternalLink size={16} />
                                            </a>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => setPaymentModal({ show: true, pkgName: 'Starter Package', price: 199 })}
                                                className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-purple-600/20 hover:bg-purple-600 text-purple-200 hover:text-white border border-purple-500/40 font-bold text-sm rounded-xl transition-all active:scale-95"
                                            >
                                                Upgrade Plan
                                            </button>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })()}

                <div className={`mb-12 ${isPending ? 'opacity-50 pointer-events-none select-none' : ''}`}>
                    <h2 className="text-2xl font-bold mb-6 flex items-center gap-2 text-white"><Users className="text-purple-500"/> My Team Performance</h2>
                    <div className="bg-neutral-900 border border-gray-800 rounded-2xl overflow-hidden shadow-2xl relative"> 
                        {isPending && (
                            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center text-center bg-black/40 backdrop-blur-[2px]">
                                <Lock className="text-gray-400 mb-2" size={24} />
                                <span className="text-sm font-bold text-gray-300">Team metrics locked</span>
                            </div>
                        )}
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm whitespace-nowrap">
                                <thead className="bg-black text-gray-400 uppercase text-xs font-bold tracking-wider border-b border-gray-800">
                                    <tr>
                                        <th className="p-5">Name</th>
                                        <th className="p-5">Email</th>
                                        <th className="p-5">Joined Date</th>
                                        <th className="p-5">Phone</th>
                                        <th className="p-5">Package</th>
                                        <th className="p-5">Status</th>
                                        <th className="p-5 text-right">Commission</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-800">
                                    {referrals.length === 0 ? (
                                        <tr>
                                            <td colSpan={7} className="p-12 text-center text-gray-500">
                                                <div className="flex flex-col items-center gap-3">
                                                    <Users size={40} className="opacity-20"/>
                                                    <p>No referrals yet. Start sharing your link!</p>
                                                </div>
                                            </td>
                                        </tr>
                                    ) : (
                                        referrals.map(r => (
                                            <tr key={r.id} className="hover:bg-white/5 transition-colors group">
                                                <td className="p-5 font-bold text-white flex items-center gap-3">
                                                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-600 to-blue-600 flex items-center justify-center text-xs text-white">{r.full_name?.[0] || 'U'}</div>
                                                    {r.full_name || 'User'}
                                                </td>
                                                <td className="p-5 text-gray-500">{r.email || '-'}</td>
                                                <td className="p-5 text-gray-500">{new Date(r.created_at).toLocaleDateString()}</td>
                                                <td className="p-5 text-gray-500 font-mono">{r.phone_number || '-'}</td>
                                                <td className="p-5">
                                                    {r.package_name?.includes('Pro') && r.payment_status === 'approved' ? (
                                                        <span className="px-3 py-1 rounded-full border text-xs font-bold bg-yellow-900/20 border-yellow-600 text-yellow-500">
                                                            Pro Package
                                                        </span>
                                                    ) : r.package_name?.includes('Pro') && r.payment_status === 'pending' ? (
                                                        <span className="px-3 py-1 rounded-full border text-xs font-bold bg-orange-900/20 border-orange-600 text-orange-500 flex items-center gap-1 w-fit">
                                                            <Loader2 size={12} className="animate-spin"/> Pro (Pending)
                                                        </span>
                                                    ) : r.package_name?.toLowerCase() === 'free' ? (
                                                            <span className="px-3 py-1 rounded-full border text-xs font-bold bg-gray-800/50 border-gray-600 text-gray-400">
                                                                Free Trial
                                                            </span>
                                                        ) : (
                                                            <span className="px-3 py-1 rounded-full border text-xs font-bold bg-blue-900/20 border-blue-700 text-blue-400">
                                                                Starter
                                                            </span>
                                                        )}
                                                </td>
                                                <td className="p-5">
                                                    {r.is_active ? 
                                                        <span className="flex items-center gap-1.5 text-green-400 text-xs font-bold"><span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span> Active</span> 
                                                        : <span className="flex items-center gap-1.5 text-red-400 text-xs font-bold"><span className="w-2 h-2 rounded-full bg-red-500"></span> Pending</span>
                                                    }
                                                </td>
                                                <td className="p-5 text-right font-mono font-bold text-green-400">
                                                    {r.is_active ? (r.payment_status === 'pending' && r.package_name?.includes('Pro') ? '+ ₹120' : `+ ₹${getCommission(r.package_name)}`) : '-'}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                {/* 🌟 PRIME STORE SALES SECTION */}
                {(() => {
                    const pendingStoreCommission = storeOrders
                        .filter((o) => o.commission_status === 'pending')
                        .reduce((sum, o) => sum + Number(o.commission_amount || 0), 0);
                    const approvedStoreCommission = storeOrders
                        .filter((o) => o.commission_status === 'approved')
                        .reduce((sum, o) => sum + Number(o.commission_amount || 0), 0);

                    return (
                        <div className={`mb-12 ${isPending ? 'opacity-50 pointer-events-none select-none' : ''}`}>
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                                <h2 className="text-2xl font-bold flex items-center gap-2 text-white">
                                    <ShoppingBag className="text-purple-500" /> Prime Store Sales
                                </h2>
                                <div className="flex flex-wrap items-center gap-3">
                                    <div className="px-4 py-2 rounded-full bg-yellow-500/10 border border-yellow-500/30 text-xs font-bold text-yellow-300 flex items-center gap-2">
                                        <Clock size={14} />
                                        <span>Pending Store Commission: ₹{pendingStoreCommission.toFixed(2)}</span>
                                    </div>
                                    <div className="px-4 py-2 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-300 flex items-center gap-2">
                                        <CheckCircle2 size={14} />
                                        <span>Approved Store Commission: ₹{approvedStoreCommission.toFixed(2)}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="bg-neutral-900 border border-gray-800 rounded-2xl overflow-hidden shadow-2xl">
                                {storeOrders.length === 0 ? (
                                    <div className="p-10 text-center flex flex-col items-center gap-3">
                                        <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-full text-purple-400">
                                            <ShoppingBag size={28} />
                                        </div>
                                        <p className="text-gray-300 font-semibold text-sm">No referred Prime Store orders yet.</p>
                                        <p className="text-gray-500 text-xs max-w-md">
                                            Share official Prime Store merch with your friends to earn affiliate commissions when orders are delivered.
                                        </p>
                                        <a
                                            href={STORE_URL}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 bg-white text-black hover:bg-gray-200 font-bold text-xs rounded-xl transition-all shadow-lg active:scale-95"
                                        >
                                            Open Prime Store &amp; Share First Tee <ExternalLink size={14} />
                                        </a>
                                    </div>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-sm whitespace-nowrap">
                                            <thead className="bg-black text-gray-400 uppercase text-xs font-bold tracking-wider border-b border-gray-800">
                                                <tr>
                                                    <th className="p-5">Order Code</th>
                                                    <th className="p-5">Date</th>
                                                    <th className="p-5">Order Total</th>
                                                    <th className="p-5">Commission Earned</th>
                                                    <th className="p-5 text-right">Status</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-800">
                                                {storeOrders.map((order) => {
                                                    const orderTotal = Number(
                                                        order.order_total ?? order.total_amount ?? order.amount ?? 0
                                                    );
                                                    const commissionAmt = Number(order.commission_amount ?? 0);
                                                    const isApprovedOrder = order.commission_status === 'approved';

                                                    return (
                                                        <tr key={order.id || order.order_code} className="hover:bg-white/5 transition-colors">
                                                            <td className="p-5 font-mono font-bold text-white">
                                                                {order.order_code || '-'}
                                                            </td>
                                                            <td className="p-5 text-gray-400">
                                                                {order.created_at
                                                                    ? new Date(order.created_at).toLocaleDateString()
                                                                    : '-'}
                                                            </td>
                                                            <td className="p-5 text-gray-200 font-medium">
                                                                ₹{orderTotal.toFixed(2)}
                                                            </td>
                                                            <td className="p-5 font-mono font-bold text-green-400">
                                                                ₹{commissionAmt.toFixed(2)}
                                                            </td>
                                                            <td className="p-5 text-right">
                                                                {isApprovedOrder ? (
                                                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold bg-emerald-900/20 border-emerald-600/50 text-emerald-400">
                                                                        Approved
                                                                    </span>
                                                                ) : (
                                                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold bg-yellow-900/20 border-yellow-600/50 text-yellow-400">
                                                                        Pending
                                                                    </span>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })()}

                <div className="mt-12 flex justify-center pb-12">
                    {isPending ? (
                        <div className="px-8 py-4 bg-gray-900 text-gray-500 border border-gray-800 rounded-full font-bold text-lg flex items-center gap-3 cursor-not-allowed">
                            <Lock size={24} className="text-gray-600" /> Premium Courses (Locked)
                        </div>
                    ) : (
                        <Link href="/courses" className="px-8 py-4 bg-white text-black rounded-full font-bold text-lg hover:bg-gray-200 transition-all flex items-center gap-2 shadow-lg hover:shadow-xl">
                            <PlayCircle size={24} /> Start Watching Courses
                        </Link>
                    )}
                </div>
            </div>
        )}
      </main>

      <style jsx global>{`
        @keyframes slideInRight {
          from { opacity: 0; transform: translateX(100%); }
          to { opacity: 1; transform: translateX(0); }
        }
        .animate-slide-in-right { animation: slideInRight 0.3s ease-out; }
      `}</style>
    </div>
  );
}