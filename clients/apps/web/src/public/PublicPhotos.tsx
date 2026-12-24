import { useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { projectCopy } from './projectCopy';

const MAX_THUMBS = 8;

/** One large photo with the others below it. */
export function PublicPhotos({ photos: all, alt }: { photos: string[]; alt: string }) {
  const photos = [...new Set(all)];
  const { locale } = useLocale();
  const t = projectCopy[locale];
  const [chosen, setChosen] = useState(0);
  return (
    <div className="pub-photos">
      <PropertyPhoto key={photos[chosen]} src={photos[chosen]} alt={alt} loading="eager" className="pub-photo" />
      {photos.length > 1 && (
        <ul>
          {photos.slice(0, MAX_THUMBS).map((photo, index) => (
            <li key={photo}>
              <button type="button" aria-label={t.photo(index + 1)} aria-pressed={index === chosen} onClick={() => setChosen(index)}>
                <PropertyPhoto src={photo} alt="" className="size-full" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
