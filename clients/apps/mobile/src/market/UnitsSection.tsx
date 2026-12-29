import { useInfiniteQuery } from '@tanstack/react-query';
import { marketplace, type UnitSearchParams } from '@yallabroker/core';
import { catalogCopy, marketCopy, marketplaceCopy } from '@yallabroker/core/copy';
import House from 'lucide-react-native/icons/house';
import SlidersHorizontal from 'lucide-react-native/icons/sliders-horizontal';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocale, useTr } from '../session/locale';
import { Button } from '../ui/Button';
import { Empty } from '../ui/Empty';
import { Grid } from '../ui/Grid';
import { QueryView } from '../ui/Screen';
import { Select } from '../ui/Select';
import { Sheet } from '../ui/Sheet';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { UnitCard } from './UnitCard';
import { MARKET_KEY, useSavedIds } from './useMarket';

const PAGE = 20;
const MILLION = 1_000_000;
const PRICE_STEPS = [3, 5, 8, 12, 20];
const NO_FILTER = { unitType: 0, bedrooms: 0, maxPrice: 0 };

/** Units of all projects with the broker's usual questions: type, rooms and the highest price. */
export function UnitsSection({ search }: { search: string }) {
  const { locale } = useLocale();
  const tr = useTr();
  const t = marketplaceCopy[locale];
  const own = marketCopy[locale];
  const cat = catalogCopy[locale];
  const [filter, setFilter] = useState(NO_FILTER);
  const [sortBy, setSortBy] = useState<NonNullable<UnitSearchParams['sortBy']>>('newest');
  const [choosing, setChoosing] = useState(false);
  const savedIds = useSavedIds();
  const units = useInfiniteQuery({
    queryKey: [...MARKET_KEY, 'units', search, filter, sortBy],
    queryFn: ({ pageParam }) =>
      marketplace.units({ search: search || undefined, unitType: filter.unitType || undefined, bedrooms: filter.bedrooms || undefined, maxPrice: filter.maxPrice * MILLION || undefined, sortBy, page: pageParam, pageSize: PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.totalCount ? last.page + 1 : undefined),
  });
  const active = Object.values(filter).filter((value) => value > 0).length;
  const price = (value: number) => tr(`Up to ${value}M`, `لحد ${value} مليون`);

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Txt look="small" color={colors.slate600} style={{ flex: 1 }}>{units.data?.pages[0] ? own.found(units.data.pages[0].totalCount) : ''}</Txt>
        <Button small variant={active > 0 ? 'primary' : 'glass'} icon={SlidersHorizontal} label={active > 0 ? tr(`Filters (${active})`, `فلتر (${active})`) : tr('Filters', 'فلتر')} onPress={() => setChoosing(true)} />
      </View>
      <QueryView query={units} shape="cards">
        {({ pages }) => {
          const items = pages.flatMap((page) => page.items);
          return items.length === 0 ? (
            <Empty icon={House} title={t.empty.units} />
          ) : (
            <Grid>{items.map((unit) => <UnitCard key={unit.id} unit={unit} isSaved={savedIds.has(unit.id)} />)}</Grid>
          );
        }}
      </QueryView>
      {units.hasNextPage && <Button variant="glass" label={own.more} busy={units.isFetchingNextPage} onPress={() => void units.fetchNextPage()} />}
      {choosing && (
        <Sheet title={tr('Find a unit', 'دور على وحدة')} onClose={() => setChoosing(false)}>
          <Select label={cat.type} value={filter.unitType} onChange={(unitType) => setFilter({ ...filter, unitType })} options={[{ value: 0, label: t.filters.allUnitTypes }, ...Object.entries(cat.unitTypes).map(([value, label]) => ({ value: Number(value), label }))]} />
          <Select label={t.filters.bedrooms} value={filter.bedrooms} onChange={(bedrooms) => setFilter({ ...filter, bedrooms })} options={[{ value: 0, label: t.filters.anyBedrooms }, ...[1, 2, 3, 4, 5].map((value) => ({ value, label: String(value) }))]} />
          <Select label={t.filters.maxPrice} value={filter.maxPrice} onChange={(maxPrice) => setFilter({ ...filter, maxPrice })} options={[{ value: 0, label: tr('Any price', 'أي سعر') }, ...PRICE_STEPS.map((value) => ({ value, label: price(value) }))]} />
          <Select
            label={own.sort}
            value={sortBy}
            onChange={setSortBy}
            options={[
              { value: 'newest', label: t.filters.sortNewest },
              { value: 'price_asc', label: t.filters.sortPriceAsc },
              { value: 'price_desc', label: t.filters.sortPriceDesc },
              { value: 'area_desc', label: t.filters.sortAreaDesc },
            ]}
          />
          <Button label={tr('Show the units', 'اعرض الوحدات')} onPress={() => setChoosing(false)} />
          {active > 0 && <Button variant="glass" label={t.filters.reset} onPress={() => setFilter(NO_FILTER)} />}
        </Sheet>
      )}
    </>
  );
}
