'use client';

import React, { useEffect, useState } from 'react';
import { X, Plus, Trash2, Check, Bookmark } from 'lucide-react';
import {
  BrandKit,
  CAPTION_PRESETS,
  FramingLayout,
  SmartEditSettings,
  loadBrandKits,
  saveBrandKits,
} from '@/lib/pipeline/caption-presets';
import { ScriptPreference } from '@/lib/pipeline/types';

interface BrandKitDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  settings: SmartEditSettings;
  scriptPreference: ScriptPreference;
  onApply: (settings: Partial<SmartEditSettings>, script: ScriptPreference) => void;
}

export default function BrandKitDrawer({
  isOpen,
  onClose,
  settings,
  scriptPreference,
  onApply,
}: BrandKitDrawerProps) {
  const [kits, setKits] = useState<BrandKit[]>([]);
  const [newKitName, setNewKitName] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setKits(loadBrandKits());
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 2500);
  };

  const handleSaveCurrent = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newKitName.trim();
    if (!name) return;
    const kit: BrandKit = {
      id: `kit-${Date.now()}`,
      name,
      defaultScriptPreference: scriptPreference,
      createdAt: new Date().toISOString(),
      settings: { ...settings },
    };
    const next = [kit, ...kits];
    setKits(next);
    saveBrandKits(next);
    setNewKitName('');
    flash(`Saved "${name}"`);
  };

  const handleDelete = (id: string) => {
    const next = kits.filter((k) => k.id !== id);
    setKits(next);
    saveBrandKits(next);
    flash('Brand kit removed');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="brand-kit-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--fz-border)] bg-[var(--fz-surface)] p-5 sm:p-6 studio-elevation"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close brand kit drawer"
          className="absolute top-4 right-4 flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--fz-border)] bg-[var(--fz-canvas)] text-[var(--fz-ink-muted)] hover:text-[var(--fz-ink)] cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="pr-12 border-b border-[var(--fz-border)] pb-4">
          <h3 id="brand-kit-title" className="font-display text-xl font-bold text-[var(--fz-ink)] tracking-[-0.02em]">
            Brand kits &amp; defaults
          </h3>
          <p className="mt-1 text-xs sm:text-sm text-[var(--fz-ink-muted)]">
            Save caption styles, Devanagari/Hinglish script preferences, watermark handles, and end cards locally on this device.
          </p>
        </div>

        {/* Saved kits list */}
        <div className="mt-5 space-y-2.5">
          <h4 className="text-xs font-semibold text-[var(--fz-ink)]">Saved kits</h4>
          <div className="divide-y divide-[var(--fz-border)] rounded-xl border border-[var(--fz-border)] bg-[var(--fz-canvas)]">
            {kits.map((kit) => {
              const preset =
                CAPTION_PRESETS.find((p) => p.id === kit.settings.captionPresetId) || CAPTION_PRESETS[0];
              return (
                <div key={kit.id} className="flex items-center justify-between gap-3 p-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="h-8 w-8 rounded-lg shrink-0 border border-white/20 flex items-center justify-center text-[11px] font-bold"
                      style={{ backgroundColor: preset.previewPillBg, color: kit.settings.highlightHex || preset.highlightHex }}
                      aria-hidden="true"
                    >
                      Aa
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--fz-ink)] truncate">{kit.name}</p>
                      <p className="text-xs text-[var(--fz-ink-muted)] truncate">
                        {preset.name} · {kit.defaultScriptPreference === 'devanagari' ? 'हिन्दी' : kit.defaultScriptPreference === 'romanized' ? 'Romanized' : 'English'}
                        {kit.settings.watermarkHandle ? ` · ${kit.settings.watermarkHandle}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onApply(kit.settings, kit.defaultScriptPreference);
                        flash(`Applied "${kit.name}"`);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--fz-accent)] hover:bg-[var(--fz-accent-hover)] px-3 min-h-[38px] text-xs font-semibold text-[var(--fz-accent-ink)] cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Apply</span>
                    </button>
                    {!kit.id.startsWith('preset-') && (
                      <button
                        type="button"
                        onClick={() => handleDelete(kit.id)}
                        aria-label={`Delete ${kit.name}`}
                        className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-[var(--fz-border)] bg-[var(--fz-surface)] text-[var(--fz-ink-muted)] hover:text-[var(--fz-danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live current defaults editor */}
        <div className="mt-6 pt-5 border-t border-[var(--fz-border)] space-y-4">
          <h4 className="text-xs font-semibold text-[var(--fz-ink)]">Active defaults</h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="bk-handle" className="block text-xs font-medium text-[var(--fz-ink-body)] mb-1">
                Watermark handle
              </label>
              <input
                id="bk-handle"
                type="text"
                value={settings.watermarkHandle}
                onChange={(e) => onApply({ watermarkHandle: e.target.value }, scriptPreference)}
                placeholder="@yourchannel"
                className="w-full rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-canvas)] px-3 min-h-[42px] text-sm text-[var(--fz-ink)]"
              />
            </div>
            <div>
              <label htmlFor="bk-framing" className="block text-xs font-medium text-[var(--fz-ink-body)] mb-1">
                Default framing
              </label>
              <select
                id="bk-framing"
                value={settings.framingLayout}
                onChange={(e) => onApply({ framingLayout: e.target.value as FramingLayout }, scriptPreference)}
                className="w-full rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-canvas)] px-3 min-h-[42px] text-sm text-[var(--fz-ink)]"
              >
                <option value="fit">Fit with blurred backdrop</option>
                <option value="crop">Full-frame vertical crop</option>
                <option value="split">2-Speaker split screen</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="bk-endcard" className="block text-xs font-medium text-[var(--fz-ink-body)] mb-1">
              End-card call to action (optional 2.2s outro)
            </label>
            <input
              id="bk-endcard"
              type="text"
              value={settings.endCardCta}
              onChange={(e) => onApply({ endCardCta: e.target.value }, scriptPreference)}
              placeholder="Follow for daily founder & Hinglish clips"
              className="w-full rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-canvas)] px-3 min-h-[42px] text-sm text-[var(--fz-ink)]"
            />
          </div>

          <form onSubmit={handleSaveCurrent} className="pt-2 flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={newKitName}
              onChange={(e) => setNewKitName(e.target.value)}
              placeholder="New kit name (e.g. Sunday Podcast)"
              aria-label="New brand kit name"
              className="flex-1 rounded-lg border border-[var(--fz-border-strong)] bg-[var(--fz-canvas)] px-3 min-h-[44px] text-sm text-[var(--fz-ink)]"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--fz-accent)] bg-[var(--fz-accent-soft)] hover:bg-[var(--fz-accent)] hover:text-[var(--fz-accent-ink)] px-4 min-h-[44px] text-xs font-semibold text-[var(--fz-accent)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save current as kit</span>
            </button>
          </form>

          {statusMsg && (
            <p role="status" className="text-xs font-semibold text-[var(--fz-accent)] flex items-center gap-1.5">
              <Plus className="h-3.5 w-3.5 hidden" aria-hidden="true" />
              <span>{statusMsg}</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
