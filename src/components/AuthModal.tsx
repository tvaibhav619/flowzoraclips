'use client';

import React, { useState } from 'react';
import { Mail, CheckCircle2, AlertCircle, X, Sparkles, Shield, Loader2 } from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess?: (user: any) => void;
}

export default function AuthModal({ isOpen, onClose, onLoginSuccess }: AuthModalProps) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !email.includes('@')) {
      setError('Please enter a valid creator email address.');
      return;
    }

    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const res = await fetch('/api/auth/magic-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      const data = await res.json();
      if (data.success && data.user) {
        setMessage(data.message || 'Magic link sent! Check your inbox.');
        // Store in localStorage for client-side state
        if (typeof window !== 'undefined') {
          localStorage.setItem('flowzora_user', JSON.stringify(data.user));
          window.dispatchEvent(new Event('flowzora_auth_changed'));
        }
        if (onLoginSuccess) {
          onLoginSuccess(data.user);
        }
      } else {
        setError(data.error || 'Failed to send magic link. Please try again.');
      }
    } catch (err: any) {
      console.error('Magic link submission error:', err);
      setError(err.message || 'Network error occurred.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141416]/50 dark:bg-black/75 backdrop-blur-sm p-3 sm:p-4">
      <div className="relative w-full max-w-md rounded-[28px] border border-[#141416]/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#13131a] p-6 sm:p-8 shadow-[0_32px_80px_-24px_rgba(20,20,22,0.28)] dark:shadow-[0_32px_80px_-24px_rgba(0,0,0,0.85)]">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-30 flex h-8 w-8 items-center justify-center rounded-full border border-[#141416]/[0.08] bg-[#F4F4F3] text-[#3C4659] hover:text-[#141416] hover:bg-[#EAEAE7] dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-[#b4b9c7] dark:hover:text-white dark:hover:bg-white/[0.12] transition-colors cursor-pointer"
          aria-label="Close modal"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Brand Header */}
        <div className="flex items-center gap-2 mb-2 pr-8">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#111318] dark:bg-[#f4f5f7] text-white dark:text-[#0a0b10] font-bold text-sm">
            F
          </div>
          <span className="font-bold text-sm tracking-tight text-[#141416] dark:text-white">
            FLOWZORA Clips
          </span>
        </div>

        <h3 className="text-xl font-bold text-[#141416] dark:text-white tracking-tight mt-3">
          Sign in to save your clips
        </h3>
        <p className="mt-1.5 text-xs text-[#3C4659] dark:text-[#b4b9c7] leading-relaxed">
          No passwords required. We&apos;ll send a secure magic link to your email. Free during public beta.
        </p>

        {message ? (
          <div className="mt-6 rounded-2xl border border-[#111318]/15 bg-[#F1F2F6] dark:border-white/15 dark:bg-white/[0.06] p-5 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-[#111318] dark:text-[#f4f5f7] mb-2" />
            <h4 className="text-sm font-bold text-[#141416] dark:text-white">Check your inbox</h4>
            <p className="mt-1 text-xs text-[#3C4659] dark:text-[#b4b9c7]">{message}</p>
            <button
              onClick={onClose}
              className="mt-4 w-full rounded-full bg-[#141416] py-2.5 text-xs font-semibold text-white hover:bg-[#2A2A2E] dark:bg-white dark:text-[#0b0b10] dark:hover:bg-[#e4e4e7] transition-colors cursor-pointer"
            >
              Continue to studio
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-semibold text-[#141416] dark:text-[#f4f4f5] mb-1.5">
                Creator email address
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#626B82] dark:text-[#8b91a1]" />
                <input
                  id="email"
                  type="email"
                  required
                  placeholder="podcast@creator.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-[#141416]/[0.12] bg-[#F4F4F3]/60 pl-10 pr-4 py-2.5 text-sm text-[#141416] placeholder-[#626B82] focus:border-[#111318] focus:bg-white dark:border-white/[0.12] dark:bg-[#191c27] dark:text-white dark:placeholder-[#8b91a1] dark:focus:border-[#f4f5f7] dark:focus:bg-[#1f2330] focus:outline-none transition-colors"
                />
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 dark:bg-[#2a1215] dark:border-[#ef4444]/30 p-3 text-xs text-red-700 dark:text-[#fecaca]">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-[#f87171]" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-full bg-[#111318] hover:bg-[#272b36] dark:bg-[#f4f5f7] dark:hover:bg-white py-3 text-xs font-semibold text-white dark:text-[#0a0b10] transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-white" />
                  <span>Sending magic link...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 text-white" />
                  <span>Send magic link</span>
                </>
              )}
            </button>

            <div className="pt-1 flex items-center justify-center gap-1.5 text-xs text-[#626B82] dark:text-[#8b91a1]">
              <Shield className="h-3.5 w-3.5 text-[#111318] dark:text-[#f4f5f7]" />
              <span>Zero spam · Free during public beta</span>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
