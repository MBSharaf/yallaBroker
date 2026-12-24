import { catalogCopy } from '@yallabroker/core/copy';
import { ProjectStatus, UnitStatus, VisibilityMode, type Unit } from '@yallabroker/core';
import { resolveProjectGallery, resolveProjectPhoto, resolveUnitPhoto } from '../spatial/demoMedia';
import type { SampleState } from './data';
import { json, problem } from './respond';

export const sharedLink = (kind: 'p' | 'u', id: string) => `${window.location.origin}${window.location.pathname}#/${kind}/${id}`;

const coverOf = (unit: Unit) => unit.coverImageUrl ?? resolveUnitPhoto(unit.id, unit.projectId);

function openPlaces(state: SampleState) {
  const own = state.projects.map((project) => ({ project, developerName: state.profile.companyName }));
  const others = state.market.flatMap((developer) => developer.projects.map((project) => ({ project, developerName: developer.name })));
  return {
    places: [...own, ...others].filter(({ project }) => project.status === ProjectStatus.Published && (project.visibilityMode === VisibilityMode.Public || project.visibilityMode === VisibilityMode.SummaryOnly)),
    units: [...state.units, ...state.market.flatMap((developer) => developer.units)].filter((unit) => unit.visibilityMode === VisibilityMode.Public && unit.status !== UnitStatus.Suspended),
  };
}

function findUnit(id: string, state: SampleState) {
  const { places, units } = openPlaces(state);
  const unit = units.find((item) => item.id === id);
  const place = places.find(({ project }) => project.id === unit?.projectId && project.visibilityMode === VisibilityMode.Public);
  return unit && place ? { unit, ...place } : null;
}

/** The same public answers as the server: no unit code, no commission and no contacts. */
export function publicListing(path: string, state: SampleState): Response | null {
  const [, kind, id = ''] = /^\/public\/(projects|units)\/([^/]+)$/.exec(path) ?? [];
  if (kind === 'units') {
    const found = findUnit(id, state);
    if (!found) return problem(404, 'UNIT_NOT_FOUND');
    const { unit, project, developerName } = found;
    return json({
      id, projectId: project.id, projectName: project.name, developerName, city: project.city, district: project.district, type: unit.type, areaSqm: unit.areaSqm, bedrooms: unit.bedrooms, bathrooms: unit.bathrooms,
      floor: unit.floor, view: unit.view, finishing: unit.finishing, description: unit.description, price: unit.price, currencyCode: 'EGP', downPayment: unit.downPayment,
      installmentYears: unit.installmentYears ?? project.installmentYears, deliveryDate: project.deliveryDate, status: unit.status, photos: [coverOf(unit), ...resolveProjectGallery(project.id)],
    });
  }
  if (kind !== 'projects') return null;
  const { places, units } = openPlaces(state);
  const place = places.find(({ project }) => project.id === id);
  if (!place) return problem(404, 'PROJECT_NOT_FOUND');
  const { project, developerName } = place;
  const open = project.visibilityMode === VisibilityMode.Public ? units.filter((unit) => unit.projectId === id && unit.status === UnitStatus.Available) : [];
  return json({
    name: project.name, developerName, type: project.type, city: project.city, district: project.district, fromPrice: project.fromPrice, description: project.description, facilities: project.facilities,
    deliveryDate: project.deliveryDate, downPaymentPercent: project.downPaymentPercent, installmentYears: project.installmentYears, photos: [resolveProjectPhoto(project.id, project.type), ...resolveProjectGallery(project.id)],
    units: open.toSorted((a, b) => a.price - b.price).slice(0, 60).map((unit) => ({ id: unit.id, type: unit.type, areaSqm: unit.areaSqm, bedrooms: unit.bedrooms, floor: unit.floor, price: unit.price, currencyCode: 'EGP', coverUrl: coverOf(unit) })),
  });
}

export function unitMessage(id: string, isArabic: boolean, state: SampleState): Response {
  const found = findUnit(id, state);
  if (!found) return problem(409, 'CONTENT_NOT_PUBLIC');
  const { unit, project, developerName } = found;
  const [link, price] = [sharedLink('u', id), unit.price.toLocaleString('en-US')];
  const name = catalogCopy[isArabic ? 'ar' : 'en'].unitTypes[unit.type];
  return json({
    link,
    text: isArabic
      ? `*${name} في ${project.name}* من ${developerName}\n${unit.areaSqm} م² · ${project.district}، ${project.city}\nالسعر: ${price} جنيه\n\nالصور والتفاصيل:\n${link}`
      : `*${name} in ${project.name}* by ${developerName}\n${unit.areaSqm} sqm · ${project.district}, ${project.city}\nPrice: EGP ${price}\n\nPhotos and details:\n${link}`,
  });
}
