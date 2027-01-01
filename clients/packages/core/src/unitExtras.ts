export const PaymentFrequency = { Monthly: 1, Quarterly: 2 } as const;

/** Where a unit is, which model it follows, and its payment terms beside the down payment and the years. */
export interface UnitExtras {
  phase: string | null;
  building: string | null;
  /** Units of one model share their drawings. */
  modelCode: string | null;
  floorPosition: string | null;
  facesStreet: boolean | null;
  facing: string | null;
  /** The garden or the roof. */
  outdoorAreaSqm: number | null;
  maintenanceDeposit: number | null;
  deliveryPayment: number | null;
  /** Empty means monthly. */
  paymentFrequency: number | null;
}

export type UnitExtraField = keyof UnitExtras;

export const NO_EXTRAS: UnitExtras = {
  phase: null, building: null, modelCode: null, floorPosition: null, facesStreet: null, facing: null, outdoorAreaSqm: null, maintenanceDeposit: null, deliveryPayment: null, paymentFrequency: null,
};

export const UNIT_EXTRA_FIELDS = Object.keys(NO_EXTRAS) as UnitExtraField[];
export const isUnitExtra = (field: string): field is UnitExtraField => field in NO_EXTRAS;

/** The values as a form holds them. An empty text means "not set". */
export const unitExtraValues = (extras: UnitExtras | null | undefined) =>
  Object.fromEntries(UNIT_EXTRA_FIELDS.map((field) => [field, String(extras?.[field] ?? '')])) as Record<UnitExtraField, string>;

/** Reads the values of a form back. */
export function readUnitExtras(values: Record<UnitExtraField, string>): UnitExtras {
  const text = (field: UnitExtraField) => values[field].trim() || null;
  const number = (field: UnitExtraField) => (values[field].trim() ? Number(values[field]) : null);
  return {
    phase: text('phase'),
    building: text('building'),
    modelCode: text('modelCode'),
    floorPosition: text('floorPosition'),
    facesStreet: values.facesStreet ? values.facesStreet === 'true' : null,
    facing: text('facing'),
    outdoorAreaSqm: number('outdoorAreaSqm'),
    maintenanceDeposit: number('maintenanceDeposit'),
    deliveryPayment: number('deliveryPayment'),
    paymentFrequency: number('paymentFrequency'),
  };
}
