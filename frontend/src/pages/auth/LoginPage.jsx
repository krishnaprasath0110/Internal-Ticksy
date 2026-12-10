import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { m } from 'framer-motion';
import { Mail, Lock, AlertCircle, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { login as authLogin } from '../../services/auth';
import jwtDecode from 'jwt-decode';

const LoginPage = () => {
  const navigate = useNavigate();
  const { login: contextLogin, isAuthenticated } = useAuth();
  const [formData, setFormData] = useState({ email: '', password: '' });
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
    <div className="min-h-screen bg-gradient-to-br from-[#F4F6FA] via-[#EEF2FF]/45 to-[#F4F6FA] dark:from-[#090B10] dark:via-[#0F172A]/50 dark:to-[#090B10] flex flex-col justify-center px-4 py-12">
      <m.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="mx-auto w-full max-w-sm"
      >
        <div className="flex flex-col items-center mb-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-card mb-3">
            <img
              src="/img/fut-favicon.png"
              alt="Int-Ticksy"
              className="h-6 w-6 object-contain"
            />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Sign in to Int-Ticksy
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            Futurense Enterprise Helpdesk
          </p>
        </div>

        <div className="surface-card p-6 sm:p-7">
          <form className="space-y-4" onSubmit={handleSubmit}>
            {error && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40 p-3 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">{error.message}</div>
                  {error.description && <div className="mt-0.5 opacity-90">{error.description}</div>}
                </div>
              </div>
            )}

            <div>
              <label htmlFor="email" className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="name@futurense.com"
                  className="input-field !pl-9"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="password" className="block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white transition-colors"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="••••••••"
                  className="input-field !pl-9"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-black w-full !py-2 mt-2"
            >
              {loading ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white dark:border-gray-900/30 dark:border-t-gray-900" />
              ) : (
                <>
                  <span>Sign in</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-[11px] text-gray-400">
          Need access? Contact your platform administrator.
        </p>
      </m.div>
    </div>
  );
};

export default LoginPage;
