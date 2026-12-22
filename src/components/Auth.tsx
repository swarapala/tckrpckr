import Wordmark from './Wordmark';
import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase, emailLinkFailed } from '../lib/supabase';
import { authErrorText } from '../lib/authErrors';

const Auth: React.FC = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState(
    emailLinkFailed ? 'That link has expired or was already used. Try signing in, or ask for a new link.' : ''
  );
  const [notice, setNotice] = useState('');
  // The address waiting for its confirmation email, which can be sent again
  const [unconfirmed, setUnconfirmed] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);
  
  const { signIn, signUp } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setUnconfirmed('');
    
    // Validation
    if (!isLogin && password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    
    setLoading(true);

    try {
      if (isLogin) {
        const { error } = await signIn(email, password);
        if (error) {
          setError(authErrorText(error));
          if (error.code === 'email_not_confirmed') setUnconfirmed(email);
        }
      } else {
        const { error } = await signUp(email, password, fullName);
        if (error) setError(authErrorText(error));
        else {
          setNotice(
            `We've sent a link to ${email}. Open it to finish creating your account. If it isn't there in a few minutes, look in your spam folder. Already have an account? Sign in instead.`
          );
          setUnconfirmed(email);
        }
      }
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const resendConfirmation = async () => {
    setLoading(true);
    setError('');
    setNotice('');
    const { error } = await supabase.auth.resend({ type: 'signup', email: unconfirmed });
    if (error) setError(authErrorText(error));
    else setNotice(`We've sent a new link to ${unconfirmed}.`);
    setLoading(false);
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(resetEmail, {
        redirectTo: 'https://strikewiz.com/reset-password',
      });

      if (error) {
        setError(authErrorText(error));
      } else {
        setResetSent(true);
      }
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen min-h-[100dvh] panel-green flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        {/* Logo and Title */}
        <div className="text-center mb-8">
          <h1 className="mb-3 flex justify-center">
            <Wordmark size="lg" />
          </h1>
          <p className="text-white/70 text-lg">Clear market data and plain-English research</p>
          <div className="gold-rule mx-auto mt-6" />
        </div>

        {/* Login Card */}
        <div className="sheet bg-black rounded-xl p-5 sm:p-8 border border-white/10">
          <div className="flex border border-white/15 rounded-lg overflow-hidden mb-6" role="group" aria-label="Sign in or create an account">
            <button
              onClick={() => {
                setIsLogin(true);
                setError('');
                setNotice('');
                setUnconfirmed('');
              }}
              className={`flex-1 py-2.5 px-2 sm:px-4 whitespace-nowrap font-medium transition-colors ${
                isLogin
                  ? 'bg-emerald-700 text-onaccent'
                  : 'text-white/75 hover:bg-white/5'
              }`}
            >
              Sign in
            </button>
            <button
              onClick={() => {
                setIsLogin(false);
                setError('');
                setNotice('');
                setUnconfirmed('');
              }}
              className={`flex-1 py-2.5 px-2 sm:px-4 whitespace-nowrap font-medium transition-colors ${
                !isLogin
                  ? 'bg-emerald-700 text-onaccent'
                  : 'text-white/75 hover:bg-white/5'
              }`}
            >
              Create account
            </button>
          </div>
          
          <form onSubmit={handleSubmit} className="space-y-4">
            {!isLogin && (
              <div>
                <label className="block text-sm font-medium text-white/80 mb-2">
                  Name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required={!isLogin}
                  className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-emerald-600/50 focus:ring-2 focus:ring-emerald-600/20 transition-all text-white placeholder:text-white/60"
                  placeholder="First and Last Name"
                />
              </div>
            )}
            
            <div>
              <label className="block text-sm font-medium text-white/80 mb-2">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-emerald-600/50 focus:ring-2 focus:ring-emerald-600/20 transition-all text-white placeholder:text-white/60"
                placeholder="you@example.com"
                />
            </div>

            <div>
              <label className="block text-sm font-medium text-white/80 mb-2">
                Password {!isLogin && <span className="text-white/70 text-sm">(min 6 characters)</span>}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  className="w-full px-4 py-3 pr-12 bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-emerald-600/50 focus:ring-2 focus:ring-emerald-600/20 transition-all text-white placeholder:text-white/60"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-0 top-0 h-full w-12 flex items-center justify-center text-white/70 hover:text-white transition-colors"
                >
                  {showPassword ? (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
              {!isLogin && password.length > 0 && password.length < 6 && (
                <p className="text-red-400 text-sm mt-1">Password must be at least 6 characters</p>
              )}
            </div>

            {isLogin && (
              <div className="text-right">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setResetEmail(email);
                    setShowForgotPassword(true);
                  }}
                  className="py-2 text-sm text-emerald-400 hover:underline"
                >
                  Forgot password?
                </button>
              </div>
            )}

            {!isLogin && (
              <div>
                <label className="block text-sm font-medium text-white/80 mb-2">
                  Confirm Password
                </label>
                <input
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required={!isLogin}
                  className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-emerald-600/50 focus:ring-2 focus:ring-emerald-600/20 transition-all text-white placeholder:text-white/60"
                  placeholder="••••••••"
                />
                {confirmPassword && password !== confirmPassword && (
                  <p className="text-red-400 text-sm mt-1">Passwords don't match</p>
                )}
              </div>
            )}

            {error && (
              <div role="alert" className="text-sm p-3 rounded-lg bg-red-500/10 text-red-400 border border-red-500/20">
                {error}
              </div>
            )}
            {notice && (
              <div role="status" className="p-3 rounded-lg bg-green-500/10 text-green-400 border border-green-500/20 break-words">
                {notice}
              </div>
            )}
            {unconfirmed && (
              <button
                type="button"
                onClick={resendConfirmation}
                disabled={loading}
                className="w-full border border-white/15 hover:bg-white/5 disabled:opacity-60 py-3 rounded-lg transition-colors"
              >
                Send the link again
              </button>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 disabled:cursor-not-allowed text-onaccent font-semibold py-3 px-4 rounded-lg transition-colors"
            >
              {loading ? 'Loading...' : isLogin ? 'Sign in' : 'Create account'}
            </button>

            {!isLogin && (
              <p className="text-sm text-white/75">
                By creating an account, you agree to the{' '}
                <a href="/terms" target="_blank" rel="noopener" className="text-emerald-400 underline">Terms</a> and{' '}
                <a href="/privacy" target="_blank" rel="noopener" className="text-emerald-400 underline">Privacy page</a>.
              </p>
            )}
          </form>
        </div>

        {/* Footer */}
        <div className="text-center mt-8 text-sm text-white/70">
          <p>© 2026 strikewiz · Market data from Alpaca · Not financial advice</p>
          <p className="mt-1">
            <a href="/terms" className="inline-block px-3 py-2 underline hover:text-white">Terms</a>
            <a href="/privacy" className="inline-block px-3 py-2 underline hover:text-white">Privacy</a>
          </p>
        </div>
      </div>

      {/* Forgot Password Modal */}
      {showForgotPassword && (
        <div className="fixed inset-0 !mt-0 bg-scrim/60 flex items-center justify-center z-50 p-4">
          <div className="sheet bg-black border border-white/15 rounded-xl p-5 sm:p-8 max-w-md w-full max-h-full overflow-y-auto">
            <h3 className="text-2xl mb-4">Reset your password</h3>
            
            {!resetSent ? (
              <form onSubmit={handlePasswordReset} className="space-y-4">
                <p className="text-white/75 text-sm mb-4">
                  Enter your email address and we'll send you a link to reset your password.
                </p>
                
                <div>
                  <label className="block text-sm font-medium text-white/80 mb-2">
                    Email
                  </label>
                  <input
                    type="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    required
                    className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-emerald-600/50 focus:ring-2 focus:ring-emerald-600/20 transition-all text-white placeholder:text-white/60"
                    placeholder="you@example.com"
                  />
                </div>

                {error && (
                  <div role="alert" className="text-sm p-3 rounded-lg bg-red-500/10 text-red-400 border border-red-500/20">
                    {error}
                  </div>
                )}

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForgotPassword(false);
                      setResetEmail('');
                      setError('');
                    }}
                    className="flex-1 border border-white/15 hover:bg-white/5 py-3 rounded-lg transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 bg-emerald-700 text-onaccent hover:bg-emerald-800 disabled:opacity-60 py-3 rounded-lg transition-colors"
                  >
                    {loading ? 'Sending...' : 'Send reset link'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="text-center py-4">
                
                <p className="text-white/80 mb-6">
                  If there's an account for {resetEmail}, we've sent it a link to choose a new password. It can take a few minutes. Look in your spam folder too.
                </p>
                <button
                  onClick={() => {
                    setShowForgotPassword(false);
                    setResetSent(false);
                    setResetEmail('');
                    setError('');
                  }}
                  className="bg-emerald-700 text-onaccent hover:bg-emerald-800 px-6 py-3 rounded-lg transition-colors"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Auth;