'use client';
import { useState, useEffect, Suspense } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { User, Mail, Lock, Gift, ArrowRight, Phone, Loader2, ShieldCheck, Eye, EyeOff, Zap, Clock } from 'lucide-react';
import { toast } from 'react-hot-toast';
import PackageCheckoutCard from '@/components/PackageCheckoutCard';

function RegisterForm() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [loggedInUser, setLoggedInUser] = useState<{ id: string; email?: string } | null>(null);
  
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  
  // 🌟 NEW: State to track which plan they selected on the homepage
  const [selectedPlan, setSelectedPlan] = useState('');
  
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const ref = searchParams.get('ref');
    if (ref) setReferralCode(ref);

    // 🌟 NEW: Get the plan from the URL parameters
    const plan = (searchParams.get('plan') || '').toLowerCase();
    if (plan) setSelectedPlan(plan);

    let isMounted = true;
    const checkSession = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!isMounted) return;
      if (user) {
        const isPaidPlan = plan === 'basic' || plan === 'starter' || plan === 'pro';
        if (isPaidPlan) {
          setLoggedInUser({ id: user.id, email: user.email });
        } else {
          router.replace('/dashboard');
          return;
        }
      }
      setCheckingAuth(false);
    };
    checkSession();
    return () => { isMounted = false; };
  }, [searchParams, router]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password !== confirmPassword) return toast.error("Passwords do not match!");

    const strongPasswordRegex = /^(?=.*[0-9])(?=.*[!@#$%^&*])[a-zA-Z0-9!@#$%^&*]{6,}$/;
    if (!strongPasswordRegex.test(password)) {
        return toast.error("Password must be at least 6 characters, include 1 number, and 1 special symbol (e.g. @, #, $)");
    }

    const phoneRegex = /^[0-9]{10}$/;
    if (!phoneRegex.test(phone)) return toast.error("Please enter a valid 10-digit phone number.");

    setLoading(true);

    const cleanReferralCode = referralCode.trim().toUpperCase();

    const { data: existingUser } = await supabase
        .from('profiles')
        .select('id')
        .eq('email', email.toLowerCase())
        .maybeSingle();

    if (existingUser) {
        setLoading(false);
        return toast.error("This email is already registered. Please login instead.");
    }

    let sponsorId = null;
    if (cleanReferralCode) {
        const { data: sponsorExists, error: sponsorError } = await supabase
            .from('profiles')
            .select('id')
            .eq('referral_code', cleanReferralCode) 
            .maybeSingle();

        if (sponsorError || !sponsorExists) {
            setLoading(false);
            return toast.error("Invalid Sponsor Code! Please check and try again.");
        }
        sponsorId = sponsorExists.id; 
    }
    
    const randomNums = Math.floor(1000 + Math.random() * 9000);
    const newReferralCode = fullName.split(' ')[0].toUpperCase().replace(/[^A-Z]/g, '') + randomNums;

    // 🌟 NEW: Calculate Free Tier Expiration Logistics
    let packageName = null;
    let planExpiresAt = null;
    let isActive = false; // Default to false so paid users must verify payment first

    if (selectedPlan === 'free') {
        packageName = 'free';
        isActive = true; // Free users get instant dashboard access
        
        // Calculate the exact date 2 months from right now
        const expirationDate = new Date();
        expirationDate.setMonth(expirationDate.getMonth() + 2);
        planExpiresAt = expirationDate.toISOString();
    }

    try {
        const { error: authError } = await supabase.auth.signUp({
            email,
            password,
            options: {
                data: {
                    full_name: fullName,
                    phone_number: phone,
                    referral_code: newReferralCode,
                    referred_by: sponsorId,
                    // 🌟 NEW: Passing the plan data directly into the user's metadata
                    package_name: packageName,
                    plan_expires_at: planExpiresAt,
                    is_active: isActive
                },
            },
        });

        if (authError) throw authError;

        try {
            await fetch('/api/send', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: email, 
                    userName: fullName,
                    type: 'welcome',
                    subject: 'Welcome to NewarPrime! 🚀'
                }),
            });
        } catch (emailError) {
            console.error("Email engine skipped a beat, but user is registered:", emailError);
        }
        
        toast.success("Account Created! Please check your email to verify your account before logging in.");
        setTimeout(() => router.push('/login'), 1500);

    } catch (error: any) {
        toast.error(error.message);
        setLoading(false);
    }
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#050505]">
        <Loader2 className="animate-spin text-purple-500" size={32} />
      </div>
    );
  }

  if (
    loggedInUser &&
    (selectedPlan === 'basic' || selectedPlan === 'starter' || selectedPlan === 'pro')
  ) {
    return (
      <PackageCheckoutCard
        userId={loggedInUser.id}
        userEmail={loggedInUser.email}
        planParam={selectedPlan}
      />
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#050505] p-4 font-sans relative overflow-hidden py-12">
       {/* Premium Grid Background */}
       <div className="absolute inset-0 bg-[linear-gradient(to_right,#4f4f4f2e_1px,transparent_1px),linear-gradient(to_bottom,#4f4f4f2e_1px,transparent_1px)] bg-[size:14px_24px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)]"></div>
       
       {/* Ambient Glow Effects */}
       <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-purple-600/10 rounded-full blur-[150px] pointer-events-none mix-blend-screen"></div>
       <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-blue-600/10 rounded-full blur-[150px] pointer-events-none mix-blend-screen"></div>

       {/* Glassmorphism Card */}
       <div className="w-full max-w-[500px] bg-white/[0.02] backdrop-blur-2xl border border-white/10 p-8 sm:p-10 rounded-3xl shadow-[0_0_50px_rgba(0,0,0,0.5)] relative z-10">
          
          <div className="text-center mb-6">
              <div className="flex justify-center mb-4">
                  <img 
                      src="/logo.png" 
                      alt="NewarPrime Logo" 
                      className="w-16 h-16 object-cover rounded-full drop-shadow-[0_0_15px_rgba(147,51,234,0.3)] border border-white/10" 
                  />
              </div>

              {/* 🌟 NEW: Dynamic Plan Badge */}
              {selectedPlan === 'free' ? (
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gray-500/20 border border-gray-500/30 text-gray-300 text-xs font-bold uppercase tracking-wide mb-4">
                    <Clock size={14} className="text-gray-400"/> 2-Month Free Trial
                </div>
              ) : selectedPlan === 'starter' || selectedPlan === 'pro' ? (
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-yellow-500/20 border border-yellow-500/30 text-yellow-400 text-xs font-bold uppercase tracking-wide mb-4">
                    <Zap size={14} className="text-yellow-500"/> Premium Package
                </div>
              ) : (
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-900/30 border border-purple-500/30 text-purple-300 text-xs font-bold uppercase tracking-wide mb-4">
                    <ShieldCheck size={14} className="text-purple-400"/> #1 Affiliate Platform
                </div>
              )}

              <h2 className="text-3xl font-bold text-white mb-2 tracking-tight">Create Account</h2>
              <p className="text-gray-400 text-sm">Join thousands earning daily with NewarPrime.</p>
          </div>

          <form onSubmit={handleRegister} className="space-y-4">
              
              <div className="relative group">
                  <User className="absolute left-4 top-3.5 text-gray-500 group-focus-within:text-purple-400 transition-colors" size={20}/>
                  <input type="text" required placeholder="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl py-3.5 pl-12 pr-4 text-white placeholder:text-gray-600 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 outline-none transition-all"
                  />
              </div>

              <div className="relative group">
                  <Mail className="absolute left-4 top-3.5 text-gray-500 group-focus-within:text-purple-400 transition-colors" size={20}/>
                  <input type="email" required placeholder="Email Address" value={email} onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl py-3.5 pl-12 pr-4 text-white placeholder:text-gray-600 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 outline-none transition-all"
                  />
              </div>

              <div className="relative group">
                  <Phone className="absolute left-4 top-3.5 text-gray-500 group-focus-within:text-purple-400 transition-colors" size={20}/>
                  <input type="tel" required placeholder="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl py-3.5 pl-12 pr-4 text-white placeholder:text-gray-600 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 outline-none transition-all"
                  />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Password Field */}
                  <div className="relative group">
                      <Lock className="absolute left-4 top-3.5 text-gray-500 group-focus-within:text-purple-400 transition-colors" size={20}/>
                      <input 
                        type={showPassword ? "text" : "password"} 
                        required 
                        placeholder="Password" 
                        value={password} 
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full bg-black/40 border border-white/10 rounded-xl py-3.5 pl-12 pr-10 text-white placeholder:text-gray-600 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 outline-none transition-all tracking-widest"
                      />
                      <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-3.5 text-gray-500 hover:text-purple-400 transition-colors">
                          {showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}
                      </button>
                  </div>

                  {/* Confirm Password Field */}
                  <div className="relative group">
                      <Lock className="absolute left-4 top-3.5 text-gray-500 group-focus-within:text-purple-400 transition-colors" size={20}/>
                      <input 
                        type={showConfirmPassword ? "text" : "password"} 
                        required 
                        placeholder="Confirm" 
                        value={confirmPassword} 
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full bg-black/40 border border-white/10 rounded-xl py-3.5 pl-12 pr-10 text-white placeholder:text-gray-600 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 outline-none transition-all tracking-widest"
                      />
                      <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} className="absolute right-3 top-3.5 text-gray-500 hover:text-purple-400 transition-colors">
                          {showConfirmPassword ? <EyeOff size={18}/> : <Eye size={18}/>}
                      </button>
                  </div>
              </div>

              <div className="relative group pt-2">
                  <Gift className="absolute left-4 top-3.5 text-purple-500/50 group-focus-within:text-purple-400 transition-colors" size={20}/>
                  <input type="text" placeholder="Sponsor Code (Optional)" value={referralCode} onChange={(e) => setReferralCode(e.target.value)}
                    className="w-full bg-purple-900/10 border border-purple-500/30 rounded-xl py-3.5 pl-12 pr-4 text-white placeholder:text-purple-300/50 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 outline-none transition-all"
                  />
              </div>

              <button 
                type="submit" 
                disabled={loading}
                className="w-full bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white font-bold py-4 rounded-xl shadow-[0_0_20px_rgba(147,51,234,0.3)] hover:shadow-[0_0_30px_rgba(147,51,234,0.5)] transition-all flex items-center justify-center gap-2 mt-6"
              >
                  {loading ? <Loader2 className="animate-spin" size={20}/> : <>Create Account <ArrowRight size={20}/></>}
              </button>
          </form>

          <p className="text-center text-gray-400 text-sm mt-8">
              Already have an account? <Link href="/login" className="text-white font-bold hover:text-purple-400 transition-colors">Sign in</Link>
          </p>
       </div>
    </div>
  );
}

export default function Register() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[#050505] flex items-center justify-center text-white">
        <Loader2 className="animate-spin" size={32} />
      </div>
    }>
      <RegisterForm />
    </Suspense>
  );
}