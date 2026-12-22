import type { ReactNode } from 'react';
import { PageHead, SiteFrame } from '../public/SiteFrame';
import type { StageName } from '../public/stage/views';

interface AuthCardProps {
  /** May have marked words, as in `Headline`. */
  title: string;
  tone?: 'mint' | 'lavender';
  text?: string;
  view?: StageName;
  footer?: ReactNode;
  children: ReactNode;
}

/** The signed-out account pages: the form on one side and the building on the other. */
export function AuthCard({ title, tone, text, view = 'front', footer, children }: AuthCardProps) {
  return (
    <SiteFrame title={title}>
      <PageHead title={title} tone={tone} lead={text} view={view}>
        <div className="pub-box pub-form is-one">
          {children}
          {footer && <div className="flex flex-wrap justify-between gap-x-3">{footer}</div>}
        </div>
      </PageHead>
    </SiteFrame>
  );
}

export function FormError({ children }: { children?: string }) {
  if (!children) return null;
  return (
    <p role="alert" className="pub-note is-bad">
      {children}
    </p>
  );
}
