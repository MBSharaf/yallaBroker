import { useQuery } from '@tanstack/react-query';
import { catalog, CatalogAssetOwnerKind, CatalogAssetRole, marketplace, type MarketplaceUnitDetail, type Unit } from '@yallabroker/core';
import { DEVELOPER_KEY } from '../developer/queries';
import { eachOnce } from '../market/Gallery';
import { MARKET_KEY } from '../market/useMarket';

interface UnitPhotos {
  photos: string[];
  /** The unit has no photo of its own, so this is the cover of its project. */
  ofProject: boolean;
}

const orProject = (own: string[], cover: string | null | undefined): UnitPhotos => (own.length > 0 || !cover ? { photos: own, ofProject: false } : { photos: [cover], ofProject: true });
const isPicture = ({ contentType }: { contentType: string }) => contentType.startsWith('image/');

/** What signs a link, for our own storage and for S3. It is new in every answer. */
const SIGNATURE = /[?&](?:exp|sig|X-Amz-[\w-]+)=[^&]*/g;

/** The server gives a unit without a photo the cover of its project, and only the address tells. */
export const isSamePicture = (one: string | null, other: string | null) => one !== null && one.replace(SIGNATURE, '') === other?.replace(SIGNATURE, '');

/** For the developer, who owns the unit. The server sends the photos apart from the unit. */
export function useOwnUnitPhotos(unitId: string, unit: Unit | undefined) {
  const ownerKind = CatalogAssetOwnerKind.Unit;
  const assets = useQuery({ queryKey: [...DEVELOPER_KEY, 'assets', ownerKind, unitId], queryFn: () => catalog.assets(ownerKind, unitId) });
  const own = (assets.data ?? []).filter(isPicture).sort((a, b) => Number(b.role === CatalogAssetRole.Cover) - Number(a.role === CatalogAssetRole.Cover));
  const projectId = unit?.projectId ?? '';
  const project = useQuery({ queryKey: [...DEVELOPER_KEY, 'project', projectId], queryFn: () => catalog.project(projectId), enabled: projectId !== '' && !assets.isPending && own.length === 0 });
  return orProject(own.map(({ signedUrl }) => signedUrl), project.data?.coverImageUrl);
}

/** For a broker in the market. The server sends no cover with a single unit, so the one of its project is asked for. */
export function useMarketUnitPhotos(detail: MarketplaceUnitDetail | undefined) {
  const own = eachOnce((detail?.assets ?? []).filter(isPicture).map(({ url }) => url));
  const projectId = detail?.summary.projectId ?? '';
  const project = useQuery({ queryKey: [...MARKET_KEY, 'project', projectId], queryFn: () => marketplace.project(projectId), enabled: projectId !== '' && own.length === 0 });
  return orProject(own, detail?.summary.coverImageUrl ?? project.data?.summary.coverImageUrl);
}
