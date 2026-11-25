/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  PenTool,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Lock,
  Mail,
  User as UserIcon,
  BookOpen
} from 'lucide-react';
import { authErrorMessage, authService, isAuthRateLimitError } from '../../services/authService';
import { InkButton } from '../common/InkButton';
import { validateNewPassword } from './authValidation';

interface AuthViewProps {
  onSuccess: () => void;
  initialError?: string | null;
  recoveryMode?: boolean;
}

export const AuthView: React.FC<AuthViewProps> = ({ onSuccess, initialError = null, recoveryMode = false }) => {
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot' | 'reset'>(recoveryMode ? 'reset' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialError);
  const [resetSent, setResetSent] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [emailCooldownUntil, setEmailCooldownUntil] = useState<number | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [confirmationPending, setConfirmationPending] = useState(false);

  useEffect(() => {
    if (!emailCooldownUntil) return;
    const update = () => {
      const remaining = Math.max(0, Math.ceil((emailCooldownUntil - Date.now()) / 1000));
      setCooldownSeconds(remaining);
      if (remaining === 0) setEmailCooldownUntil(null);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [emailCooldownUntil]);

  const startEmailCooldown = () => setEmailCooldownUntil(Date.now() + 60_000);

  const requestConfirmation = async () => {
    if (cooldownSeconds > 0) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      await authService.resendConfirmation(email);
      startEmailCooldown();
      setSuccessMsg('Confirmation email requested. Check your inbox and spam folder.');
    } catch (error) {
      if (isAuthRateLimitError(error)) startEmailCooldown();
      setErrorMsg(authErrorMessage(error, 'Unable to resend the confirmation email.'));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      if (mode === 'login') {
        if (!email.includes('@')) {
          throw new Error('Please enter a valid email address');
        }
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters');
        }
        await authService.login(email, password);
        onSuccess();
      } else if (mode === 'signup') {
        if (cooldownSeconds > 0) throw new Error(`Please wait ${cooldownSeconds} seconds before requesting another email.`);
        if (!displayName.trim()) {
          throw new Error('Please provide your author display name');
        }
        if (!email.includes('@')) {
          throw new Error('Please enter a valid email address');
        }
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters');
        }
        const result = await authService.signUp(displayName, email, password);
        if (result.confirmationRequired) {
          startEmailCooldown();
          setConfirmationPending(true);
          setSuccessMsg('Account created. Check your email to confirm your account before signing in.');
        } else {
          onSuccess();
        }
      } else if (mode === 'reset') {
        const validationError = validateNewPassword(password, confirmPassword);
        if (validationError) throw new Error(validationError);
        await authService.updatePassword(password);
        setSuccessMsg('Password updated successfully. Redirecting you to sign in…');
        await new Promise((resolve) => window.setTimeout(resolve, 800));
        await authService.logout();
        onSuccess();
      } else {
        if (cooldownSeconds > 0) throw new Error(`Please wait ${cooldownSeconds} seconds before requesting another email.`);
        if (!email.includes('@')) {
          throw new Error('Please enter your account email');
        }
        await authService.resetPassword(email);
        startEmailCooldown();
        setResetSent(true);
      }
    } catch (err: any) {
      if (isAuthRateLimitError(err)) startEmailCooldown();
      setErrorMsg(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFDF7] flex flex-col justify-center select-none p-4 sm:p-6 lg:p-12">
      <div className="max-w-5xl w-full mx-auto bg-[#FFFFFF] border-2 border-[#252238] shadow-[8px_8px_0px_#252238] rounded overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left Side: Narrow Form (The Focal Point) */}
        <div className="lg:col-span-5 p-6 sm:p-10 flex flex-col justify-between space-y-6">
          <div>
            {/* Brand Logo */}
            <div className="flex items-center gap-3 mb-8">
              <div className="w-10 h-10 bg-[#FFD447] border-2 border-[#252238] shadow-[2px_2px_0px_#252238] rounded flex items-center justify-center">
                <PenTool className="w-5 h-5 text-[#252238]" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold text-[#252238] tracking-tight">
                  Meri Comic
                </h1>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#5F5B70]">
                  AI Comic Studio Workspace
                </p>
              </div>
            </div>

            {/* Mode Title */}
            <div className="mb-6">
              <h2 className="text-xl font-black text-[#252238]">
                {mode === 'login' && 'Sign In to Workspace'}
                {mode === 'signup' && 'Create Author Account'}
                {mode === 'forgot' && 'Reset Password'}
                {mode === 'reset' && 'Choose a New Password'}
              </h2>
              <p className="text-xs text-[#5F5B70] mt-1 max-w-[45ch]">
                {mode === 'login' && 'Access your multi-page comic projects and generation quotas.'}
                {mode === 'signup' && 'Register your FYP author profile and unlock 100 studio credits.'}
                {mode === 'forgot' && 'Enter your email to receive recovery instructions.'}
                {mode === 'reset' && 'Set a new password for your Meri Comic account.'}
              </p>
            </div>

            {/* Error Banner */}
            {errorMsg && (
              <div className="mb-4 p-3 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs font-bold text-[#252238] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[#252238] shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && !resetSent && (
              <div className="mb-4 p-3 bg-[#FFD447]/30 border-2 border-[#252238] rounded text-xs font-bold text-[#252238] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {resetSent ? (
              <div className="p-4 bg-[#FFD447]/30 border-2 border-[#252238] rounded text-xs text-[#252238] font-bold space-y-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#252238]" />
                  <span>Password recovery link dispatched</span>
                </div>
                <p className="text-[11px] font-normal text-[#5F5B70]">
                  Check {email} for verification instructions.
                </p>
                {cooldownSeconds > 0 && <p className="text-[11px] font-normal text-[#5F5B70]">You can request another link in {cooldownSeconds}s.</p>}
                <InkButton size="sm" variant="primary" disabled={loading || cooldownSeconds > 0} onClick={() => void handleSubmit({ preventDefault: () => undefined } as React.FormEvent)}>
                  Resend reset link
                </InkButton>
                <InkButton size="sm" variant="secondary" onClick={() => setMode('login')}>
                  Return to Sign In
                </InkButton>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'signup' && (
                  <div>
                    <label className="block text-xs font-black uppercase tracking-wider text-[#252238] mb-1">
                      Author Name
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-[#5F5B70] absolute left-3 top-3" />
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="e.g. Hamza Tariq"
                        required
                        className="w-full pl-9 pr-3 py-2 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs font-bold text-[#252238]"
                      />
                    </div>
                  </div>
                )}

                {mode !== 'reset' && <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-[#252238] mb-1">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#5F5B70] absolute left-3 top-3" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="author@institution.edu.pk"
                      required
                      className="w-full pl-9 pr-3 py-2 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs font-bold text-[#252238]"
                    />
                  </div>
                </div>}

                {mode !== 'forgot' && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-black uppercase tracking-wider text-[#252238]">
                        Password
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => setMode('forgot')}
                          className="text-[11px] font-bold text-[#5F5B70] hover:text-[#252238] hover:underline"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#5F5B70] absolute left-3 top-3" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        required
                        className="w-full pl-9 pr-10 py-2 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs font-bold text-[#252238]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-2.5 text-[#5F5B70] hover:text-[#252238]"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'reset' && (
                  <div>
                    <label className="block text-xs font-black uppercase tracking-wider text-[#252238] mb-1">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-[#FFFDF7] border-2 border-[#252238] rounded text-xs font-bold text-[#252238]"
                    />
                  </div>
                )}

                <div className="pt-2">
                  <InkButton
                    type="submit"
                    variant="primary"
                    size="md"
                    className="w-full"
                    disabled={loading}
                    icon={loading ? <Loader2 className="w-4 h-4 animate-spin" /> : undefined}
                  >
                    {loading
                      ? 'Authenticating…'
                      : mode === 'login'
                      ? 'Sign In to Studio'
                      : mode === 'signup'
                      ? 'Create Account'
                      : mode === 'reset'
                      ? 'Update Password'
                      : 'Send Reset Link'}
                  </InkButton>
                </div>
              </form>
            )}
            {confirmationPending && mode === 'signup' && (
              <div className="mt-3 text-center">
                <InkButton size="sm" variant="secondary" disabled={loading || cooldownSeconds > 0} onClick={() => void requestConfirmation()}>
                  {cooldownSeconds > 0 ? `Resend confirmation in ${cooldownSeconds}s` : 'Resend confirmation email'}
                </InkButton>
              </div>
            )}
          </div>

          {/* Mode Switcher */}
          <div className="pt-4 border-t-2 border-[#F3EFE4] text-center text-xs text-[#5F5B70]">
            {mode === 'login' ? (
              <p>
                Don't have an account?{' '}
                <button
                  type="button"
                  onClick={() => setMode('signup')}
                  className="font-extrabold text-[#252238] hover:underline"
                >
                  Create one now
                </button>
              </p>
            ) : (
              <p>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="font-extrabold text-[#252238] hover:underline"
                >
                  Sign in
                </button>
              </p>
            )}
            <div className="mt-2 text-[10px] text-[#5F5B70]">
              Supabase Authentication • Secure Session Handling
            </div>
          </div>
        </div>

        {/* Right Side: One Large Hand-Built Comic-Panel Illustration */}
        <div className="hidden lg:flex lg:col-span-7 bg-[#F3EFE4] border-l-2 border-[#252238] p-8 flex-col justify-between relative overflow-hidden">
          {/* Subtle panel frame */}
          <div className="border-2 border-[#252238] bg-[#FFFDF7] p-4 rounded-xs shadow-[4px_4px_0px_#252238] flex-1 flex flex-col justify-between">
            {/* Header tag */}
            <div className="flex items-center justify-between pb-2 border-b-2 border-[#252238]">
              <span className="text-[10px] font-black uppercase text-[#252238]">
                Panel #0 • Studio Origin
              </span>
              <span className="text-[10px] font-bold text-[#5F5B70]">
                Ink & Paper Engine
              </span>
            </div>

            {/* Inked Illustration Graphic */}
            <div className="relative flex-1 flex items-center justify-center p-6">
              <svg viewBox="0 0 400 300" className="w-full h-full max-h-72">
                <rect x="20" y="20" width="360" height="260" fill="#FFFDF7" stroke="#252238" strokeWidth="2.5" />
                {/* Draft desk perspective */}
                <line x1="20" y1="200" x2="380" y2="200" stroke="#252238" strokeWidth="2" />
                <line x1="120" y1="200" x2="60" y2="280" stroke="#252238" strokeWidth="2" />
                <line x1="280" y1="200" x2="340" y2="280" stroke="#252238" strokeWidth="2" />
                {/* Open comic draft pages */}
                <rect x="90" y="70" width="105" height="150" rx="2" fill="#FFFFFF" stroke="#252238" strokeWidth="2" transform="rotate(-6 140 145)" />
                <rect x="205" y="70" width="105" height="150" rx="2" fill="#FFFFFF" stroke="#252238" strokeWidth="2" transform="rotate(6 255 145)" />
                {/* Yellow accent marker cap */}
                <rect x="180" y="220" width="40" height="12" rx="2" fill="#FFD447" stroke="#252238" strokeWidth="2" />
                {/* Dip Pen */}
                <line x1="260" y1="210" x2="320" y2="250" stroke="#252238" strokeWidth="4" />
                <polygon points="320,250 330,256 322,260" fill="#252238" />
                {/* Comic Speech Bubble */}
                <path d="M120,40 Q200,20 280,40 Q300,70 240,90 L220,110 L220,90 Q120,90 120,40 Z" fill="#FFFFFF" stroke="#252238" strokeWidth="2" />
                <text x="200" y="62" textAnchor="middle" fontFamily="'Manrope', sans-serif" fontWeight="800" fontSize="11" fill="#252238">
                  From Story Beats to Finished Comic
                </text>
              </svg>
            </div>

            {/* Bottom Caption */}
            <div className="pt-2 border-t-2 border-[#252238] flex items-center justify-between text-[11px] font-bold text-[#252238]">
              <span>Meri Comic • SEECS Final Year Project</span>
              <span>v1.0-Demonstration</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
