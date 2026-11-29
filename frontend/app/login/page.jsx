'use client';

import { useBlockingLoading } from '@/components/shared/GlobalLoading';
import { useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import { useAuthContext } from '@/context/AuthContext';
import Link from 'next/link';

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuthContext();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  useBlockingLoading(loading);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (sessionStorage.getItem('voiceed:session-expired')) {
      sessionStorage.removeItem('voiceed:session-expired');
      setError('Your session has expired. Please log in again.');
    } else if (params.has('error')) {
      setError('Unable to sign in with Google. Please try again.');
    }
  }, []);

  const handleGoogleLogin = async () => {
    try {
      setLoading(true);
      setError('');

      const { supabase } = await import('@/lib/supabaseClient');

      // Preserve intended destination after OAuth
      const next = sessionStorage.getItem('shielded_return_url') || '/dashboard';
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
        },
      });

      if (error) {
        throw new Error(error.message);
      }
    } catch {
      setError('Unable to sign in with Google. Please try again.');
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const value = identifier.trim();
    const errors = {};
    if (!value) errors.identifier = 'Please enter your email address.';
    else if (value.includes('@') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
      errors.identifier = 'Please enter a valid email address.';
    if (!password) errors.password = 'Please enter your password.';
    setFieldErrors(errors);
    if (errors.identifier || errors.password) {
      if (!value && !password) setError('Please enter your email address and password.');
      e.currentTarget.querySelector(errors.identifier ? '#identifier' : '#password')?.focus();
      return;
    }
    setLoading(true);
    try {
      await login(value, password);

      const returnUrl = sessionStorage.getItem('shielded_return_url');
      if (returnUrl) {
        sessionStorage.removeItem('shielded_return_url');
        router.replace(
          returnUrl.startsWith('/') &&
            !returnUrl.startsWith('//') &&
            !returnUrl.includes('\\')
            ? returnUrl
            : '/dashboard'
        );
      } else {
        router.replace('/dashboard');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="login-page">
        {/* Centered Login Card Only - No Left Branding */}
        <div className="login-centered-container">
          <div className="login-card">
            <div className="login-card-header">
              <h2>Welcome Back</h2>
              <p>Sign in to access your VoiceED account</p>
            </div>

            {error && (
              <div className="error-message" role="alert">
                {error}
              </div>
            )}

            <form id="loginForm" noValidate onSubmit={handleSubmit}>
              <div className="input-group">
                <label htmlFor="identifier" className="input-label">
                  Email or School ID
                </label>
                <div className="input-wrapper">
                  <i className="fas fa-user input-icon-left" aria-hidden="true"></i>
                  <input
                    type="text"
                    id="identifier"
                    placeholder="Enter your email or school ID"
                    required
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      setFieldErrors(previous => ({ ...previous, identifier: undefined }));
                    }}
                    aria-invalid={Boolean(fieldErrors.identifier)}
                    aria-describedby={fieldErrors.identifier ? 'identifier-error' : undefined}
                    disabled={loading}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                  />
                </div>
                {fieldErrors.identifier && <p id="identifier-error" className="error-message" role="alert">{fieldErrors.identifier}</p>}
              </div>

              <div className="input-group">
                <label htmlFor="password" className="input-label">
                  Password
                </label>
                <div className="input-wrapper">
                  <i className="fas fa-lock input-icon-left" aria-hidden="true"></i>
                  <input
                    type="password"
                    id="password"
                    placeholder="Enter your password"
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setFieldErrors(previous => ({ ...previous, password: undefined }));
                    }}
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                    disabled={loading}
                    autoComplete="current-password"
                  />
                </div>
                {fieldErrors.password && <p id="password-error" className="error-message" role="alert">{fieldErrors.password}</p>}
              </div>

              <div className="form-options">
                <label className="checkbox-label">
                  <input type="checkbox" /> Remember me
                </label>
                <Link href="/forgot-password" className="forgot-link">
                  Forgot Password?
                </Link>
              </div>

              <button type="submit" className="login-button" disabled={loading}>
                {loading ? (
                  <>
                    <i className="fas fa-spinner fa-spin" aria-hidden="true"></i>
                    Logging in...
                  </>
                ) : (
                  'Log In'
                )}
              </button>

              <div className="divider">
                <span>or continue with</span>
              </div>

              <button
                type="button"
                className="google-button"
                onClick={handleGoogleLogin}
                disabled={loading}
              >
                <img
                  src="/google.svg"
                  alt="Google"
                  className="google-icon"
                  aria-hidden="true"
                />
                <span>Continue with Google</span>
              </button>
            </form>

            <p className="register-text">
              Don&apos;t have an account? <Link href="/register">Create one</Link>
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
