'use client';

import {
  BookOpen,
  Compass,
  Gamepad2,
  Library,
  Mic,
  PenLine,
  PlaySquare,
  Sparkles,
} from 'lucide-react';
import type { NavTab } from '@/types';

interface BottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  lowBatteryMode: boolean;
}

const MOBILE_TABS: {
  id: NavTab;
  label: string;
  Icon: typeof PlaySquare;
}[] = [
  { id: 'feed', label: 'Feed', Icon: PlaySquare },
  { id: 'arcade', label: 'Play', Icon: Gamepad2 },
  { id: 'grammar', label: 'Grammar', Icon: Sparkles },
  { id: 'vault', label: 'Vault', Icon: Library },
  { id: 'speak', label: 'Speak', Icon: Mic },
  { id: 'read', label: 'Read', Icon: BookOpen },
  { id: 'write', label: 'Write', Icon: PenLine },
  { id: 'map', label: 'Map', Icon: Compass },
];

export function BottomNav({ activeTab, onSelectTab }: BottomNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      style={{
        backgroundColor: 'var(--bg-header)',
        borderColor: 'var(--border-subtle)',
      }}
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t pb-safe backdrop-blur-xl"
    >
      <div className="flex items-center overflow-x-auto no-scrollbar px-1 h-[60px]">
        {MOBILE_TABS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              style={{
                color: isActive ? 'var(--accent)' : 'var(--text-muted)',
              }}
              className="flex-1 min-w-[60px] flex flex-col items-center justify-center min-h-[48px] transition-colors cursor-pointer"
            >
              <Icon
                className={`w-5 h-5 ${isActive ? 'stroke-[2.4]' : 'stroke-[1.8]'}`}
                aria-hidden="true"
              />
              <span className="text-[10px] font-semibold tracking-tight mt-0.5 leading-none">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
