'use client';

import {
  BatteryLow,
  Database,
  FileUp,
  Flame,
  Moon,
  Mountain,
  ShieldCheck,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AppTheme, NavTab } from '@/types';

interface TopBarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenSyllabusModal: () => void;
  lowBatteryMode: boolean;
  onToggleLowBattery: () => void;
  theme: AppTheme;
  onChangeTheme: (theme: AppTheme) => void;
  soundMuted: boolean;
  onToggleSound: () => void;
  comboCount: number;
  streakDays: number;
  streakShields: number;
  xp: number;
  totalCatalogItems: number;
  dbMode: 'neon' | 'pglite';
}

const NAV_ITEMS: { id: NavTab; label: string }[] = [
  { id: 'feed', label: 'Feed' },
  { id: 'arcade', label: 'Play' },
  { id: 'grammar', label: 'Grammar' },
  { id: 'vault', label: 'Vault' },
  { id: 'speak', label: 'Speak' },
  { id: 'read', label: 'Read' },
  { id: 'write', label: 'Write' },
  { id: 'map', label: 'Map' },
];

const THEMES: { id: AppTheme; label: string; Icon: typeof Sun }[] = [
  { id: 'editorial', label: 'Editorial', Icon: Sun },
  { id: 'midnight', label: 'Midnight', Icon: Moon },
  { id: 'alpine', label: 'Alpine', Icon: Mountain },
];

export function TopBar({
  activeTab,
  onSelectTab,
  onOpenSyllabusModal,
  lowBatteryMode,
  onToggleLowBattery,
  theme,
  onChangeTheme,
  soundMuted,
  onToggleSound,
  comboCount,
  streakDays,
  streakShields,
  xp,
  totalCatalogItems,
  dbMode,
}: TopBarProps) {
  return (
    <>
      <header
        style={{
          backgroundColor: 'var(--bg-header)',
          borderColor: 'var(--border-subtle)',
        }}
        className="sticky top-0 z-30 border-b backdrop-blur-xl transition-colors duration-200"
      >
        {/* Desktop Top Navigation */}
        <div className="hidden md:flex items-center justify-between gap-3 max-w-6xl mx-auto px-4 lg:px-6 h-16">
          <button
            type="button"
            onClick={() => onSelectTab('feed')}
            className="flex items-center gap-2 group cursor-pointer shrink-0"
          >
            <span
              style={{ backgroundColor: 'var(--accent)' }}
              className="w-8 h-8 rounded-xl text-white font-display font-extrabold text-sm flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform"
            >
              DR
            </span>
            <span
              style={{ color: 'var(--text-primary)' }}
              className="font-display text-lg font-extrabold tracking-tight hidden sm:inline"
            >
              DeutschReel
            </span>
          </button>

          <nav aria-label="Primary navigation" className="flex items-center gap-0.5 lg:gap-1 overflow-x-auto no-scrollbar">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  style={
                    isActive
                      ? {
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent)',
                        }
                      : { color: 'var(--text-secondary)' }
                  }
                  className="px-2.5 lg:px-3 py-2 rounded-xl text-xs lg:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90"
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 lg:gap-2 shrink-0">
            {/* 3-Theme Switcher */}
            <div
              role="group"
              aria-label="Theme switcher"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
              }}
              className="flex items-center p-1 rounded-xl border"
            >
              {THEMES.map(({ id, label, Icon }) => {
                const active = theme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-testid={`theme-btn-${id}`}
                    onClick={() => onChangeTheme(id)}
                    title={`${label} theme`}
                    aria-label={`Switch to ${label} theme`}
                    aria-pressed={active}
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--accent)',
                          }
                        : { color: 'var(--text-muted)' }
                    }
                    className="w-8 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer"
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundMuted ? 'Unmute sound effects' : 'Mute sound effects'}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
              className="w-9 h-9 rounded-xl border flex items-center justify-center hover:opacity-80 cursor-pointer"
            >
              {soundMuted ? (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenSyllabusModal}
              style={{ backgroundColor: 'var(--accent)' }}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-white text-xs font-semibold hover:opacity-95 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Import PDF</span>
              <span className="xl:hidden">PDF</span>
            </button>
          </div>
        </div>

        {/* Mobile Compact Header (< 768px) */}
        <div className="flex md:hidden items-center justify-between gap-2 px-3 h-[54px]">
          <button
            type="button"
            onClick={() => onSelectTab('feed')}
            className="flex items-center gap-2 cursor-pointer"
          >
            <span
              style={{ backgroundColor: 'var(--accent)' }}
              className="w-7 h-7 rounded-lg text-white font-display font-extrabold text-xs flex items-center justify-center"
            >
              DR
            </span>
            <span
              style={{ color: 'var(--text-primary)' }}
              className="font-display text-base font-extrabold tracking-tight"
            >
              DeutschReel
            </span>
          </button>

          <div className="flex items-center gap-1.5">
            {THEMES.map(({ id, label, Icon }) => {
              const active = theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeTheme(id)}
                  aria-label={`Switch to ${label} theme`}
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent)',
                          borderColor: 'var(--accent-border)',
                        }
                      : {
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--text-muted)',
                          borderColor: 'var(--border-subtle)',
                        }
                  }
                  className="w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer"
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              );
            })}

            <button
              type="button"
              onClick={onToggleLowBattery}
              aria-pressed={lowBatteryMode}
              aria-label="Toggle Low Energy mode"
              style={
                lowBatteryMode
                  ? {
                      backgroundColor: 'var(--accent)',
                      color: '#FFFFFF',
                      borderColor: 'var(--accent)',
                    }
                  : {
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-secondary)',
                      borderColor: 'var(--border-subtle)',
                    }
              }
              className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border text-xs font-semibold cursor-pointer"
            >
              <BatteryLow className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lowBatteryMode ? '90s' : 'Chill'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenSyllabusModal}
              style={{ backgroundColor: 'var(--accent)' }}
              className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg text-white text-xs font-semibold cursor-pointer"
            >
              <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>PDF</span>
            </button>
          </div>
        </div>
      </header>

      {/* Desktop Status Strip: XP, Combo Flame, Streak Shields, DB Catalog & Low Energy */}
      <div
        style={{
          backgroundColor: 'var(--bg-surface-2)',
          borderColor: 'var(--border-subtle)',
        }}
        className="hidden md:block border-b transition-colors"
      >
        <div className="max-w-6xl mx-auto px-6 h-11 flex items-center justify-between gap-4 text-xs">
          <div
            style={{ color: 'var(--text-secondary)' }}
            className="flex items-center gap-3 flex-wrap"
          >
            <span
              style={{ color: 'var(--accent)' }}
              className="inline-flex items-center gap-1.5 font-mono tabular-nums font-bold"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              {xp.toLocaleString()} XP
            </span>
            {comboCount >= 2 && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  style={{ color: 'var(--hindi-text)' }}
                  className="inline-flex items-center gap-1 font-mono font-bold"
                >
                  <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                  {comboCount}x Combo!
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span
              style={{ color: 'var(--text-primary)' }}
              className="font-mono tabular-nums font-semibold"
            >
              {streakDays}-day streak
            </span>
            <span aria-hidden="true">·</span>
            <span
              style={{ color: 'var(--success-text)' }}
              className="inline-flex items-center gap-1.5 font-semibold"
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="font-mono tabular-nums">{streakShields}</span> Shields
            </span>
            <span aria-hidden="true">·</span>
            <span
              style={{ color: 'var(--text-muted)' }}
              className="inline-flex items-center gap-1.5 font-mono text-[11px]"
            >
              <Database className="w-3.5 h-3.5" style={{ color: 'var(--success-text)' }} aria-hidden="true" />
              {dbMode === 'neon' ? 'Neon Postgres' : 'Local Postgres'} ({totalCatalogItems.toLocaleString()} items)
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleLowBattery}
            aria-pressed={lowBatteryMode}
            data-testid="low-battery-toggle"
            style={
              lowBatteryMode
                ? {
                    backgroundColor: 'var(--accent)',
                    color: '#FFFFFF',
                    borderColor: 'var(--accent)',
                  }
                : {
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                    borderColor: 'var(--border-subtle)',
                  }
            }
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer border"
          >
            <BatteryLow className="w-4 h-4" aria-hidden="true" />
            <span>
              Low Energy (Audio + 1-Tap Tiles): {lowBatteryMode ? 'Active' : 'Off'}
            </span>
          </button>
        </div>
      </div>
    </>
  );
}
