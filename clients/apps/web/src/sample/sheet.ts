import { ImportRowKind, ImportStatus, isUnitExtra, readUnitExtras, unitExtraValues, UnitStatus, VisibilityMode, type ImportRow, type PriceSheetImport, type Unit } from '@yallabroker/core';

/** Reads .csv and .xlsx in the browser, for the site that runs without a server. */
export async function readSheet(file: File): Promise<string[][]> {
  return /\.xlsx$/i.test(file.name) ? readExcel(await file.arrayBuffer()) : readCsv(await file.text());
}

function readCsv(text: string) {
  const source = text.replace(/^\uFEFF/, '');
  const separator = (source.split('\n')[0] ?? '').includes(';') ? ';' : ',';
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index] ?? '';
    if (quoted && char === '"' && source[index + 1] === '"') {
      cell += '"';
      index += 1;
    } else if (char === '"') quoted = !quoted;
    else if (!quoted && (char === separator || char === '\n')) {
      rows.at(-1)?.push(cell.trim());
      cell = '';
      if (char === '\n') rows.push([]);
    } else cell += char;
  }
  rows.at(-1)?.push(cell.trim());
  return rows.filter((row) => row.some(Boolean));
}

/** An .xlsx file is a zip of XML files. The list of its files is at the end. */
async function unzip(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end > 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  const files = new Map<string, () => Promise<Document>>();
  let at = view.getUint32(end + 16, true);
  for (let count = view.getUint16(end + 10, true); count > 0; count -= 1) {
    const [method, size, nameLength] = [view.getUint16(at + 10, true), view.getUint32(at + 20, true), view.getUint16(at + 28, true)];
    const start = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
    const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
    files.set(name, async () => {
      const packed = new Blob([buffer.slice(from, from + size)]);
      const text = await new Response(method === 0 ? packed : packed.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      return new DOMParser().parseFromString(text, 'application/xml');
    });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return files;
}

const textOf = (node: Element) => [...node.getElementsByTagName('t')].map((part) => part.textContent).join('');
const columnOf = (reference: string) => [...reference.replace(/\d/g, '')].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;

async function readExcel(buffer: ArrayBuffer) {
  const files = await unzip(buffer);
  const shared = [...((await files.get('xl/sharedStrings.xml')?.())?.getElementsByTagName('si') ?? [])].map(textOf);
  const sheet = await files.get([...files.keys()].filter((name) => name.startsWith('xl/worksheets/sheet')).toSorted()[0] ?? '')?.();
  return [...(sheet?.getElementsByTagName('row') ?? [])]
    .map((row) => {
      const cells: string[] = [];
      for (const cell of row.getElementsByTagName('c')) {
        const value = cell.getElementsByTagName('v')[0]?.textContent ?? '';
        const kind = cell.getAttribute('t');
        cells[columnOf(cell.getAttribute('r') ?? 'A1')] = (kind === 's' ? (shared[Number(value)] ?? '') : kind === 'inlineStr' ? textOf(cell) : value).trim();
      }
      return Array.from(cells, (text) => text ?? '');
    })
    .filter((row) => row.some(Boolean));
}

/** In order: the first field whose words are in a title takes the column. */
const FIELDS: [string, RegExp][] = [
  ['modelCode', /نموذج|model/i], ['floorPosition', /مكان|place on|position/i], ['facesStreet', /شارع|street/i], ['facing', /واجه|اتجاه|facing/i], ['outdoorAreaSqm', /حديق|روف|garden|roof/i],
  ['maintenanceDeposit', /صيان|maintenance/i], ['deliveryPayment', /دفعة ال(استلام|تسليم)|on delivery|delivery payment/i], ['paymentFrequency', /تكرار|نظام القسط|frequency|installments are/i],
  ['phase', /مرحل|phase/i], ['building', /مبن|عمار|برج|بلوك|building|block|tower/i],
  ['commission', /عمول|commission/i], ['photos', /صور|photo|image/i], ['installmentYears', /سنوات|سنين|years/i], ['downPayment', /مقدم|down/i],
  ['code', /كود|رقم|code|unit no/i], ['type', /نوع|type/i], ['areaSqm', /مساح|area/i], ['status', /حال|status/i], ['bedrooms', /غرف|bed/i],
  ['bathrooms', /حمام|bath/i], ['floor', /دور|floor/i], ['view', /طلال|view/i], ['finishing', /تشطيب|finish/i], ['price', /^(?!.*(متر|meter)).*(سعر|اجمال|إجمال|price)/i],
];
const TYPES: [RegExp, number][] = [[/تاون|town/i, 3], [/توين|twin/i, 4], [/فيلا|villa/i, 2], [/دوبلكس|duplex/i, 5], [/بنتهاوس|pent/i, 6], [/ستوديو|studio/i, 7], [/شاليه|chalet/i, 8], [/مكتب|office/i, 9], [/محل|shop/i, 10], [/عياد|clinic/i, 11], [/./, 1]];
const STATUSES: [RegExp, number][] = [[/محجوز|reserved/i, UnitStatus.Reserved], [/مباع|اتباع|sold/i, UnitStatus.Sold], [/./, UnitStatus.Available]];
const NUMBERS = ['price', 'areaSqm', 'downPayment', 'installmentYears', 'bedrooms', 'bathrooms', 'commission'];
const MONEY_OR_SHARE = ['maintenanceDeposit', 'deliveryPayment'];
const linksIn = (cell: string) => cell.split(/[\s;|]+|,\s*(?=https?:)/).filter(Boolean);

type Values = Record<string, string>;
const unitField = (field: string) => (field === 'commission' ? 'commissionPercent' : field) as keyof Unit;

function valuesOf(cells: string[], headers: string[], mapping: Values): Values | { error: string } {
  const values: Values = {};
  for (const [field, header] of Object.entries(mapping)) {
    const cell = cells[headers.indexOf(header)] ?? '';
    if (!cell) continue;
    if (NUMBERS.includes(field)) {
      const number = Number(cell.replace(/[^\d.]/g, ''));
      if (!Number.isFinite(number)) return { error: 'VALUE_OUT_OF_RANGE' };
      values[field] = String(field === 'commission' && number > 0 && number <= 0.15 ? Math.round(number * 10_000) / 100 : number);
    } else if (MONEY_OR_SHARE.includes(field)) {
      const number = Number(cell.replace(/[^\d.]/g, ''));
      const share = cell.includes('%') ? number : number > 0 && number <= 1 ? number * 100 : null;
      values[field] = String(share === null ? number : Math.round((Number(values.price) * share) / 100));
    } else if (field === 'outdoorAreaSqm') values[field] = cell.replace(/[^\d.]/g, '');
    else if (field === 'facesStreet') values[field] = String(/^(نعم|ايوه|yes|y|true|1)$/i.test(cell));
    else if (field === 'paymentFrequency') values[field] = /ربع|quarter|[3٣]/i.test(cell) ? '2' : '1';
    else if (field === 'type') values.type = String(TYPES.find(([words]) => words.test(cell))?.[1]);
    else if (field === 'status') values.status = String(STATUSES.find(([words]) => words.test(cell))?.[1]);
    else values[field] = cell;
  }
  if (!values.code) return { error: 'CODE_MISSING' };
  if (/^[=+@]/.test(values.code)) return { error: 'FORMULA_NOT_ALLOWED' };
  if (!Number(values.price)) return { error: 'PRICE_INVALID' };
  if (values.photos && linksIn(values.photos).some((link) => !link.startsWith('https://'))) return { error: 'IMAGES_INVALID' };
  return values;
}

export interface SampleImport {
  batch: PriceSheetImport;
  values: Map<string, Values>;
}

/** Compares a sheet with the units of a project, as the server does before anything is saved. */
export function previewSheet(id: string, projectId: string, fileName: string, sheet: string[][], units: Unit[]): SampleImport {
  const [headers = [], ...lines] = sheet;
  const mapping: Values = {};
  for (const header of headers) {
    const field = FIELDS.find(([name, words]) => !mapping[name] && words.test(header))?.[0];
    if (field) mapping[field] = header;
  }
  const values = new Map<string, Values>();
  const rows = lines.map((cells, index): ImportRow => {
    const read = valuesOf(cells, headers, mapping);
    const row = { rowNumber: index + 2, reopensUnit: false };
    if ('error' in read) return { ...row, kind: ImportRowKind.Error, code: null, changes: [], errorCode: read.error };
    const code = read.code ?? '';
    if (values.has(code)) return { ...row, kind: ImportRowKind.Error, code, changes: [], errorCode: 'DUPLICATE_CODE' };
    values.set(code, read);
    const unit = units.find((item) => item.projectId === projectId && item.code.toLowerCase() === code.toLowerCase());
    const changes = Object.entries(read).filter(([field]) => field !== 'code').map(([field, value]) => {
      const old = field === 'photos' ? null : isUnitExtra(field) ? unit?.extras?.[field] : unit?.[unitField(field)];
      return { field, old: old == null ? null : String(old), new: field === 'photos' ? String(linksIn(value).length) : value };
    }).filter((change) => change.old !== change.new && !(unit && change.field === 'photos'));
    return { ...row, code, changes, kind: !unit ? ImportRowKind.New : changes.length > 0 ? ImportRowKind.Changed : ImportRowKind.Unchanged, errorCode: null };
  });
  const count = (kind: number) => rows.filter((row) => row.kind === kind).length;
  return {
    values,
    batch: {
      id, projectId, fileName, status: ImportStatus.PreviewReady, headers, mapping, rows, readByAi: false, missingFromFileCount: 0,
      newCount: count(ImportRowKind.New), changedCount: count(ImportRowKind.Changed), unchangedCount: count(ImportRowKind.Unchanged), errorCount: count(ImportRowKind.Error),
    },
  };
}

/** Puts the values of one row on a unit, or on a new one. */
export function applyRow(values: Values, unit: Unit | undefined, blank: Pick<Unit, 'id' | 'projectId' | 'projectName'>): Unit {
  const target: Unit = unit ?? {
    ...blank, code: values.code ?? '', type: 1, areaSqm: 0, bedrooms: null, bathrooms: null, floor: null, view: null, finishing: null, price: 0, downPayment: null, description: null,
    status: UnitStatus.Available, visibilityMode: VisibilityMode.Public, earlyAccessEndsAtUtc: null, rowVersion: '', coverImageUrl: null,
  };
  for (const [field, value] of Object.entries(values)) {
    if (field === 'photos') target.coverImageUrl = linksIn(value)[0] ?? null;
    else if (isUnitExtra(field)) target.extras = readUnitExtras({ ...unitExtraValues(target.extras), [field]: value });
    else if (field !== 'code') Object.assign(target, { [unitField(field)]: NUMBERS.includes(field) || field === 'type' || field === 'status' ? Number(value) : value });
  }
  return target;
}
