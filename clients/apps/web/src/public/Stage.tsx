import { useLocale } from '@yallabroker/ui';
import type { CSSProperties, ReactNode } from 'react';
import { siteCopy } from './copy';
import { VIEWS, type StageName, type StageView } from './stage/views';

interface StageProps {
  view: StageName;
  children?: ReactNode;
}

/** The building, drawn first as an architect's sketch and then as a picture. */
export function Stage({ view, children }: StageProps) {
  const { locale } = useLocale();
  const { picture, sketch, fade }: StageView = VIEWS[view];
  return (
    <div className="pub-stage" style={fade ? ({ '--fade': fade } as CSSProperties) : undefined}>
      <div className="pub-stage-in">
        <svg aria-hidden className="pub-sketch" viewBox={`0 0 ${sketch.width} ${sketch.height}`}>
          <path className="is-guide" pathLength="1" d={sketch.guides} />
          <path pathLength="1" d={sketch.edges} />
          {sketch.labels.map(([x, y, text]) => (
            <text key={`${x} ${y}`} x={x} y={y}>
              {text}
            </text>
          ))}
        </svg>
        <img src={picture} alt={siteCopy[locale].views[view]} width={sketch.width} height={sketch.height} />
      </div>
      {children}
    </div>
  );
}
