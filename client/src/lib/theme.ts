import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';

// Theme tweaks ("Tally Light" design tokens that are user-adjustable at
// runtime). Values map onto the CSS custom properties in app.css.

export interface Tweaks {
  accent: string;
  live: string;
  density: 'compact' | 'regular' | 'comfy';
  radius: number;
  glow: boolean;
  grain: boolean;
}

export const TWEAK_DEFAULTS: Tweaks = {
  accent: '#f4f4f5',
  live: '#c8f135',
  density: 'regular',
  radius: 14,
  glow: true,
  grain: true,
};

export const ACCENT_OPTIONS = ['#f4f4f5', '#6c8cff', '#ff6b3d', '#2de1c2', '#c8f135'];
export const LIVE_OPTIONS = ['#c8f135', '#5ef0a8', '#ff6b3d', '#6c8cff'];

const DENSITIES: Record<Tweaks['density'], { gap: number; pad: number }> = {
  compact: { gap: 14, pad: 16 },
  regular: { gap: 20, pad: 22 },
  comfy: { gap: 28, pad: 30 },
};

const STORAGE_KEY = 'tk_tweaks';

function hexToRgb(hex: string): string {
  const c = hex.replace('#', '');
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return `${r},${g},${b}`;
}

/** Text/icon color on an accent fill, picked by luminance. */
function onAccent(hex: string): string {
  const [r, g, b] = hexToRgb(hex).split(',').map(Number);
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#0a0b0d' : '#fafafa';
}

function load(): Tweaks {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...TWEAK_DEFAULTS, ...JSON.parse(raw) };
  } catch {
    /* corrupted storage — fall back to defaults */
  }
  return TWEAK_DEFAULTS;
}

export function useTweaks(): [Tweaks, (patch: Partial<Tweaks>) => void] {
  const [tweaks, setTweaks] = useState<Tweaks>(load);

  const update = (patch: Partial<Tweaks>) => {
    setTweaks((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* private mode — theme just won't persist */
      }
      return next;
    });
  };

  // The timer-glow toggle works via a class so the CSS overrides cascade.
  useEffect(() => {
    document.documentElement.classList.toggle('no-glow', !tweaks.glow);
  }, [tweaks.glow]);

  return [tweaks, update];
}

/** CSS custom properties for the shell element. */
export function tweakStyle(t: Tweaks): CSSProperties {
  const dens = DENSITIES[t.density] ?? DENSITIES.regular;
  return {
    '--accent': t.accent,
    '--accent-rgb': hexToRgb(t.accent),
    '--on-accent': onAccent(t.accent),
    '--live': t.live,
    '--live-rgb': hexToRgb(t.live),
    '--radius': `${t.radius}px`,
    '--gap': `${dens.gap}px`,
    '--pad': `${dens.pad}px`,
    '--grain': t.grain ? 1 : 0,
  } as CSSProperties;
}
