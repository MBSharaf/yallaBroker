import { cn } from '@yallabroker/ui';

/** Stands in for a project photo until developers upload their own. */
export function ProjectArt({ gold = false, className }: { gold?: boolean; className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        'overflow-hidden rounded-panel bg-linear-to-br',
        gold ? 'from-emerald-deep to-vip-gold/70' : 'from-emerald-deep to-emerald-accent/70',
        className,
      )}
    >
      <svg viewBox="0 0 400 200" preserveAspectRatio="xMidYMax slice" className="size-full" fill="#FFFFFF">
        <circle cx="320" cy="48" r="22" fillOpacity="0.25" />
        <path d="M0 200V150h60v-40h70v30h40V80h90v60h40v-50h60v70h40v40z" fillOpacity="0.16" />
        <path d="M40 200v-70h90v-34h110v34h60v20h70v50z" fillOpacity="0.3" />
        <path d="M60 150h22v18H60zM96 150h22v18H96zM150 116h24v18h-24zM188 116h24v18h-24zM150 150h24v18h-24zM188 150h24v18h-24zM256 164h18v14h-18zM286 164h18v14h-18z" fill="#0B3D26" fillOpacity="0.45" />
      </svg>
    </div>
  );
}
