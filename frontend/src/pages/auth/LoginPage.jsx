import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { m } from 'framer-motion';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { login as authLogin } from '../../services/auth';
import jwtDecode from 'jwt-decode';

const FuturenseLogoMark = () => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="h-14 w-14 text-white"
    aria-hidden="true"
  >
    {/* Top node */}
    <circle cx="24" cy="9.5" r="3.75" stroke="currentColor" strokeWidth="2.8" />
    {/* Shoulder arch connecting left and right nodes */}
    <path
      d="M12.5 29.5V26.5C12.5 20.1487 17.6487 15 24 15C30.3513 15 35.5 20.1487 35.5 26.5V29.5"
      stroke="currentColor"
      strokeWidth="2.8"
      strokeLinecap="round"
    />
    <circle cx="12.5" cy="32.5" r="2.75" stroke="currentColor" strokeWidth="2.6" />
    <circle cx="35.5" cy="32.5" r="2.75" stroke="currentColor" strokeWidth="2.6" />
    {/* Center vertical stem with inner and bottom nodes */}
    <circle cx="24" cy="23.5" r="2.25" stroke="currentColor" strokeWidth="2.4" />
    <path
      d="M24 25.75V35.5"
      stroke="currentColor"
      strokeWidth="2.8"
      strokeLinecap="round"
    />
    <circle cx="24" cy="38.5" r="2.75" stroke="currentColor" strokeWidth="2.6" />
  </svg>
);

const LoginPage = () => {
  const navigate = useNavigate();
  const { login: contextLogin, isAuthenticated } = useAuth();
  const { isDark } = useTheme();
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ssoError = params.get('error');
    const ssoStatus = params.get('status');
    const email = params.get('email');

    if (ssoStatus === 'error' && ssoError) {
      let errorMessage = 'Login Failed';
      let errorDescription = 'An error occurred while trying to log you in. Please try again.';

      if (ssoError === 'User not found') {
        errorMessage = 'User not found';
        errorDescription = email
          ? `The email address ${email} is not registered in the helpdesk system.`
          : 'Your email is not registered in the helpdesk system.';
      } else if (ssoError === 'Account deactivated') {
        errorMessage = 'Account deactivated';
        errorDescription = 'Your account has been deactivated. Contact your administrator.';
      } else if (ssoError === 'Invalid authentication token') {
        errorMessage = 'Invalid authentication';
        errorDescription = 'Your authentication token is invalid or expired.';
      }

      setError({ message: errorMessage, description: errorDescription });
      window.history.replaceState({}, document.title, window.location.pathname);
      return;
    }

    const ssoData = params.get('sso_data');
    if (ssoData) {
      try {
        const authData = jwtDecode(ssoData);
        if (authData?.access_token && authData?.user) {
          localStorage.setItem('token', authData.access_token);
          localStorage.setItem('user', JSON.stringify(authData.user));
          const redirect = params.get('redirect') || '/dashboard';
          window.history.replaceState({}, document.title, window.location.pathname);
          navigate(redirect);
          return;
        }
      } catch {
        setError({
          message: 'Login Failed',
          description: 'An error occurred while processing your login.',
        });
      }
    }

    if (isAuthenticated) {
      navigate('/dashboard');
    }
  }, [isAuthenticated, navigate]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const { token, user } = await authLogin(formData.email, formData.password);
      contextLogin(user, token);
      navigate('/dashboard');
    } catch (err) {
      const errorDetail = err.response?.data?.detail;
      if (typeof errorDetail === 'object') {
        setError({ message: errorDetail.message, description: errorDetail.description });
      } else {
        setError({
          message: 'Login Failed',
          description: errorDetail || 'Invalid email or password. Please try again.',
        });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2">
      {/* Left Brand Panel */}
      <div
        className="relative flex flex-col justify-between overflow-hidden px-7 py-6 sm:px-9 sm:py-8 text-white bg-[#120624]"
        style={{
          backgroundImage: isDark
            ? 'linear-gradient(135deg, #2E1065 0%, #17082E 48%, #09090B 100%)'
            : 'radial-gradient(circle at 28% 44%, rgba(91, 33, 182, 0.34) 0%, transparent 56%), radial-gradient(circle at 86% 88%, rgba(131, 24, 67, 0.36) 0%, transparent 52%), linear-gradient(145deg, #0D041B 0%, #1B0933 52%, #130624 100%)',
        }}
      >
        <div className="text-sm font-normal tracking-normal text-white/95">
          Internal Ticksy
        </div>

        <div className="my-auto flex flex-col items-center text-center py-8 lg:py-0">
          <FuturenseLogoMark />
          <div className="mt-2.5 text-[26px] sm:text-[28px] font-bold tracking-tight text-white">
            Futurense
          </div>
          <blockquote className="mt-5 text-[24px] sm:text-[44px] font-semibold italic leading-[1.22] tracking-tight text-white">
            &ldquo;Every Ticket Tracked.
            <br />
            Every Issue Resolved.&rdquo;
          </blockquote>
        </div>

        <div className="hidden lg:block h-5" />
      </div>

      {/* Right Sign-in Panel */}
      <div
        className="flex items-center justify-center px-4 py-12 sm:px-8 bg-white dark:bg-zinc-950"
        style={{
          backgroundImage:
            'radial-gradient(circle at 88% 72%, rgba(203, 233, 250, 0.75) 0%, rgba(231, 245, 254, 0.35) 46%, transparent 88%)',
        }}
      >
        <m.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-[408px] rounded-2xl bg-white dark:bg-zinc-900 p-8 sm:p-9 shadow-[0_14px_45px_-12px_rgba(15,23,42,0.08)] border border-slate-100/90 dark:border-zinc-800"
        >
          <div className="mb-6">
            <h1 className="text-[22px] font-semibold tracking-tight text-slate-900 dark:text-white">
              Sign in
            </h1>
            <p className="mt-1.5 text-[13px] text-slate-500 dark:text-zinc-400">
              Enter your email and password to access your workspace.
            </p>
          </div>

          <form className="space-y-4" onSubmit={handleSubmit}>
            {error && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">{error.message}</div>
                  {error.description && (
                    <div className="mt-0.5 opacity-90">{error.description}</div>
                  )}
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="email"
                className="block text-[13px] font-medium text-slate-800 dark:text-zinc-200 mb-1.5"
              >
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={formData.email}
                onChange={handleChange}
                placeholder="name@futurense.com"
                className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 transition-colors focus:border-[#0F2544] dark:focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-[#0F2544]/10 dark:focus:ring-sky-400/20"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="password"
                  className="block text-[13px] font-medium text-slate-800 dark:text-zinc-200"
                >
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-[#0F2544] dark:text-sky-400 hover:underline transition-colors"
                >
                  Forgot password
                </Link>
              </div>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3.5 py-2.5 pr-10 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 transition-colors focus:border-[#0F2544] dark:focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-[#0F2544]/10 dark:focus:ring-sky-400/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center rounded-lg bg-[#0F2544] px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#163156] focus:outline-none focus:ring-2 focus:ring-[#0F2544]/30 disabled:opacity-60 disabled:pointer-events-none"
            >
              {loading ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              ) : (
                'Sign in'
              )}
            </button>
          </form>
        </m.div>
      </div>
    </div>
  );
};

export default LoginPage;
