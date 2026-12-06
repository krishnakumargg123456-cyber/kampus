import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  GraduationCap,
  LockKeyhole,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useAdminAuth } from '../../context/AdminAuthContext';
import campusImage from '../../assets/images/college_iit_tech_campus_1794572775766.jpg';

export const AdminLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated, login } = useAdminAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');

  if (isAuthenticated) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setEmailError('');
    setPasswordError('');

    const normalizedEmail = email.trim();
    let hasError = false;
    if (!normalizedEmail) {
      setEmailError('Enter your administrator email.');
      hasError = true;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setEmailError('Enter a valid email address.');
      hasError = true;
    }
    if (!password) {
      setPasswordError('Enter your password.');
      hasError = true;
    }
    if (hasError) return;

    setSubmitting(true);
    const result = await login(normalizedEmail, password);
    setSubmitting(false);
    if (result.ok) {
      navigate('/admin/dashboard');
    } else {
      setError(result.error || 'Authentication failed.');
    }
  };

  return (
    <main className="min-h-screen bg-[#EDEBE4] text-[#101B35]">
      <div className="mx-auto min-h-screen max-w-[1600px] overflow-hidden bg-[#F7F5EF] lg:grid lg:grid-cols-[54%_46%] lg:shadow-[0_20px_70px_rgba(20,30,55,0.10)]">
        <section className="relative hidden min-h-screen overflow-hidden lg:block">
          <img
            src={campusImage}
            alt="Modern Indian university campus"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-[linear-gradient(115deg,rgba(8,18,45,0.92)_0%,rgba(11,28,58,0.72)_42%,rgba(12,26,52,0.18)_78%,rgba(12,26,52,0.06)_100%)]" />
          <div className="relative z-10 flex min-h-full flex-col justify-between px-12 py-10 xl:px-16 xl:py-12">
            <div className="flex items-center gap-3 text-white">
              <div className="flex h-12 w-12 items-center justify-center rounded-[14px] border border-white/20 bg-white/10 backdrop-blur-sm">
                <GraduationCap className="h-8 w-8 fill-[#E6A63A] text-[#E6A63A]" strokeWidth={1.8} />
              </div>
              <div>
                <div className="text-[26px] font-black leading-none tracking-tight">KAMPUS</div>
                <div className="mt-1 text-[11px] font-semibold tracking-wide text-white/75">Student Life Super App</div>
              </div>
            </div>

            <div className="max-w-[620px] pb-8">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#F2C96D]/60 bg-[#10213D]/50 px-4 py-2 text-[11px] font-extrabold tracking-[0.16em] text-[#F4C96A] backdrop-blur-sm">
                <ShieldCheck className="h-4 w-4" />
                SUPER ADMIN CONTROL CENTER
              </div>
              <h1 className="text-[52px] font-black leading-[1.04] tracking-tight text-white xl:text-[64px]">
                One platform.
                <br />
                Every student opportunity.
              </h1>
              <p className="mt-5 max-w-[520px] text-lg font-medium leading-8 text-white/78">
                Control. Manage. Empower the KAMPUS ecosystem.
              </p>
            </div>

            <div className="flex items-center gap-3 border-t border-white/15 pt-5 text-xs font-semibold text-white/72">
              <Building2 className="h-5 w-5 text-[#E6A63A]" />
              Built for universities, students and connected campus communities
            </div>
          </div>
        </section>

        <section className="relative flex min-h-screen flex-col overflow-hidden bg-[#F8F7F2] px-5 py-5 sm:px-8 lg:px-10 xl:px-16">
          <div className="pointer-events-none absolute right-[-120px] top-[-150px] h-[360px] w-[360px] rounded-full border-[70px] border-[#E9E4D7]/55" />
          <div className="pointer-events-none absolute bottom-[-80px] left-[-100px] h-[260px] w-[260px] rounded-full border-[48px] border-[#ECE7DA]/60" />
          <div className="mx-auto flex w-full max-w-[560px] items-center justify-between lg:hidden">
            <Link to="/" className="flex items-center gap-2" aria-label="Return to KAMPUS student app">
              <GraduationCap className="h-9 w-9 fill-[#E6A63A] text-[#D99718]" />
              <span className="text-xl font-black tracking-tight text-[#101B35]">KAMPUS</span>
            </Link>
            <Link to="/" className="rounded-full border border-slate-200 p-2.5 text-slate-600" aria-label="Back to student app">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </div>

          <div className="flex flex-1 items-center justify-center py-8 lg:py-10">
            <div className="w-full max-w-[470px] lg:rounded-[26px] lg:border lg:border-[#E6E1D5] lg:bg-[#FCFBF7]/95 lg:px-9 lg:py-8 lg:shadow-[0_18px_45px_rgba(43,48,63,0.08)] xl:px-10">
              <div className="mb-7 hidden items-center gap-3 lg:flex">
                <div className="flex h-12 w-12 items-center justify-center rounded-[14px] border border-[#E8D19A] bg-[#FFF9EA]">
                  <GraduationCap className="h-8 w-8 fill-[#E6A63A] text-[#D99718]" strokeWidth={1.8} />
                </div>
                <div>
                  <div className="text-sm font-black tracking-[0.02em] text-[#101B35]">KAMPUS CONTROL CENTER</div>
                  <div className="mt-1 text-[10px] font-extrabold tracking-[0.18em] text-[#B87A09]">SUPER ADMIN PORTAL</div>
                </div>
              </div>

              <div className="mb-7 lg:hidden">
                <div className="mb-4 h-[132px] overflow-hidden rounded-[20px]">
                  <img src={campusImage} alt="Modern Indian university campus" className="h-full w-full object-cover" />
                </div>
                <div className="text-[10px] font-extrabold tracking-[0.18em] text-[#B87A09]">SUPER ADMIN CONTROL CENTER</div>
              </div>

              <h1 className="text-[30px] font-black leading-tight tracking-tight text-[#101B35] sm:text-[36px]">
                Welcome Back,
                <br className="sm:hidden" /> Super Admin
              </h1>
              <p className="mt-3 max-w-[430px] text-sm leading-6 text-[#69738A]">
                Sign in to securely manage, monitor and control the entire KAMPUS ecosystem from one centralized dashboard.
              </p>

              {error && (
                <div
                  role="alert"
                  className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-5">
                <div>
                  <label htmlFor="admin-email" className="mb-2 block text-sm font-bold text-[#25324A]">
                    Administrator Email
                  </label>
                  <div className="relative">
                    <Mail className={`absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 ${emailError ? 'text-red-500' : 'text-[#9AA3B4]'}`} />
                    <input
                      id="admin-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        if (emailError) setEmailError('');
                        if (error) setError('');
                      }}
                      aria-invalid={Boolean(emailError)}
                      aria-describedby={emailError ? 'admin-email-error' : undefined}
                      placeholder="name@kampus.edu.in"
                      className={`h-[54px] w-full rounded-[12px] border bg-white pl-12 pr-4 text-sm font-medium text-[#101B35] outline-none transition placeholder:text-[#AAB1BF] focus:ring-4 ${
                        emailError
                          ? 'border-red-300 focus:border-red-400 focus:ring-red-100'
                          : 'border-[#DDE1E8] focus:border-[#C68B22] focus:ring-[#E6A63A]/10'
                      }`}
                    />
                  </div>
                  {emailError && <p id="admin-email-error" className="mt-1.5 text-xs font-semibold text-red-600">{emailError}</p>}
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label htmlFor="admin-password" className="block text-sm font-bold text-[#25324A]">
                      Password
                    </label>
                    <p className="text-right text-xs font-semibold text-[#69738A]">
                      Forgot password? Contact your system administrator.
                    </p>
                  </div>
                  <div className="relative">
                    <LockKeyhole className={`absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 ${passwordError ? 'text-red-500' : 'text-[#9AA3B4]'}`} />
                    <input
                      id="admin-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        if (passwordError) setPasswordError('');
                        if (error) setError('');
                      }}
                      aria-invalid={Boolean(passwordError)}
                      aria-describedby={passwordError ? 'admin-password-error' : undefined}
                      placeholder="Enter administrator password"
                      className={`h-[54px] w-full rounded-[12px] border bg-white pl-12 pr-12 text-sm font-medium text-[#101B35] outline-none transition placeholder:text-[#AAB1BF] focus:ring-4 ${
                        passwordError
                          ? 'border-red-300 focus:border-red-400 focus:ring-red-100'
                          : 'border-[#DDE1E8] focus:border-[#C68B22] focus:ring-[#E6A63A]/10'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((visible) => !visible)}
                      className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#8A94A7] hover:bg-slate-50 hover:text-[#101B35]"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                  {passwordError && <p id="admin-password-error" className="mt-1.5 text-xs font-semibold text-red-600">{passwordError}</p>}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex h-[56px] w-full items-center justify-center gap-3 rounded-[12px] bg-[#12284D] text-sm font-extrabold text-white shadow-[0_10px_22px_rgba(18,40,77,0.16)] transition hover:bg-[#0D2245] focus:outline-none focus:ring-4 focus:ring-[#12284D]/15 disabled:cursor-not-allowed disabled:opacity-65"
                >
                  {submitting ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                      Verifying Secure Session
                    </>
                  ) : (
                    <>
                      Sign In to Control Center
                      <ArrowRight className="h-5 w-5" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-7 border-t border-[#EDF0F4] pt-5">
                <div className="flex items-center justify-center gap-2 text-xs font-bold text-[#68738A]">
                  <ShieldCheck className="h-4 w-4 text-[#A36E0A]" />
                  Protected Administrator Access
                  <span className="text-[#CBD0D8]">•</span>
                  RBAC Secured
                </div>
                <Link to="/" className="mx-auto mt-4 flex w-fit items-center gap-2 text-sm font-bold text-[#4E5A70] hover:text-[#12284D]">
                  <ArrowLeft className="h-4 w-4" />
                  Back to Student App
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
};
