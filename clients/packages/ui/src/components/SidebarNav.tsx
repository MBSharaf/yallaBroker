import type { LucideIcon } from 'lucide-react';
import { useRef, type MouseEvent } from 'react';
import { cn } from '../lib/cn';
import { Flip, gsap, prefersReducedMotion, useGSAP } from '../motion/gsap';

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: number;
}

export interface SidebarNavProps {
  label: string;
  items: NavItem[];
  activeId: string;
  onNavigate: (item: NavItem) => void;
}

const opensElsewhere = (event: MouseEvent) =>
  event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

/** Vertical navigation with one emerald pill that morphs to the active item. */
export function SidebarNav({ label, items, activeId, onNavigate }: SidebarNavProps) {
  const navRef = useRef<HTMLElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  // Move the pill when items appear or change order, not whenever the array is rebuilt.
  const order = items.map((item) => item.id).join();

  useGSAP(
    () => {
      const pill = pillRef.current;
      const active = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
      if (!pill) return;
      if (!active) {
        pill.hidden = true;
        return;
      }

      const wasVisible = !pill.hidden;
      const before = Flip.getState(pill);
      gsap.killTweensOf(pill);
      gsap.set(pill, { clearProps: 'transform' });
      pill.hidden = false;
      pill.style.top = `${active.offsetTop}px`;

      if (wasVisible && !prefersReducedMotion()) {
        Flip.from(before, { duration: 0.35, ease: 'power2.inOut' });
      }
    },
    { dependencies: [activeId, order] },
  );

  return (
    <nav ref={navRef} aria-label={label} className="relative">
      <span
        ref={pillRef}
        hidden
        data-active-pill
        className="spatial-pill-mint pointer-events-none absolute inset-x-0 h-[46px] rounded-btn shadow-[0_6px_20px_-8px_rgba(0,44,20,0.22)]"
      />
      <ul className="flex flex-col gap-1.5">
        {items.map((item) => {
          const active = item.id === activeId;
          const Icon = item.icon;
          return (
            <li key={item.id}>
              <a
                href={item.href}
                aria-current={active ? 'page' : undefined}
                onClick={(event) => {
                  if (opensElsewhere(event)) return;
                  event.preventDefault();
                  onNavigate(item);
                }}
                className={cn(
                  'relative flex h-[46px] items-center gap-3 rounded-btn px-4 text-[14px] transition-colors duration-200',
                  active
                    ? 'font-bold text-[#002C14]'
                    : 'font-medium text-ink-soft hover:bg-ink/[0.04] hover:text-ink',
                )}
              >
                <Icon aria-hidden className="size-[18px] shrink-0" strokeWidth={1.8} />
                <span className="truncate">{item.label}</span>
                {item.badge !== undefined && (
                  <span
                    className={cn(
                      'ms-auto rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums',
                      active
                        ? 'bg-[#002C14]/12 text-[#002C14]'
                        : 'bg-surface-muted text-ink-soft',
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
