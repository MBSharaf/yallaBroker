import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { billingApi, type BillingRegionCode, type CompanyRole } from '@yallabroker/core';
import { useState } from 'react';

interface Choice {
  audience: CompanyRole;
  /** Not set until the visitor picks one: the server then answers for the country of the visitor. */
  region?: BillingRegionCode;
}

/** Kept while the visitor moves between the home page and the prices page. */
let lastChoice: Choice = { audience: 'developer' };

export function useSitePrices() {
  const [choice, setChoice] = useState(lastChoice);
  const query = useQuery({
    queryKey: ['billing', 'pricing', choice.region ?? 'auto'],
    queryFn: () => billingApi.getPricing(choice.region && { previewRegion: choice.region }),
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });
  const catalog = query.data;

  const choose = (change: Partial<Choice>) => {
    lastChoice = { ...choice, ...change };
    setChoice(lastChoice);
  };

  return {
    query,
    catalog,
    audience: choice.audience,
    /** The server decides the country and may refuse the picked one, so what it answered is what we show. */
    region: catalog?.resolvedRegion,
    refused: Boolean(catalog && choice.region && !query.isPlaceholderData && catalog.resolvedRegion !== choice.region),
    choose,
  };
}

export type SitePrices = ReturnType<typeof useSitePrices>;
