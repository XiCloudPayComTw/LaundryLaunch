import type { ConfigurationInput, Footprint, EstimateConfig, EstimateInput, Shape, SpaceResult, Tank } from './types.ts';
import type { Selected } from './pricing.ts';

const SHAPE_RATIO: Record<Shape, number> = { '1:1': 1, '1:1.5': 1.5, '1:2': 2, '1:3': 3 };
const PING_TO_M2 = 3.305785;
const MAX_PACK_BOXES = 384;

interface Row { widthMm: number; depthMm: number; rearMm: number }
interface Box { widthMm: number; depthMm: number; rotate: boolean }
interface Room { widthMm: number; depthMm: number }

export const siteEnvelope = (input: Pick<EstimateInput, 'areaPing' | 'shape'>): SpaceResult => {
  const nominalM2 = input.areaPing * PING_TO_M2;
  const usableM2 = nominalM2 * 0.9;
  const ratio = SHAPE_RATIO[input.shape];
  return {
    nominalM2, usableM2, shortMm: Math.floor(Math.sqrt(usableM2 / ratio) * 1000),
    longMm: Math.floor(Math.sqrt(usableM2 * ratio) * 1000), layout: null, occupiedM2: null,
  };
};
const area = (box: Room): number => box.widthMm * box.depthMm;
const orientations = (box: Footprint, rotate: boolean): Room[] =>
  rotate && box.widthMm !== box.depthMm ? [box, { widthMm: box.depthMm, depthMm: box.widthMm }] : [box];

const rowsFor = (selected: Selected, rules: EstimateConfig['spaceRules']): Row[][] => {
  const parts: Row[] = [];
  for (const { spec, quantity } of selected) {
    if (!spec.dimensions || spec.serviceClearanceMm === null) return [];
    for (let i = 0; i < quantity; i += 1) parts.push({
      widthMm: spec.dimensions.widthMm, depthMm: spec.dimensions.depthMm,
      rearMm: Math.max(rules.serviceMm, spec.serviceClearanceMm),
    });
  }
  if (parts.length === 0) return [];
  const row = (pieces: Row[]): Row => ({
    widthMm: pieces.reduce((n, p) => n + p.widthMm, 0) + (pieces.length - 1) * rules.equipmentGapMm,
    depthMm: Math.max(...pieces.map((p) => p.depthMm)),
    rearMm: Math.max(...pieces.map((p) => p.rearMm)),
  });
  const options = [[row(parts)]];
  if (parts.length < 2) return options;
  // Compare width-balanced and two depth-grouped arrangements. Bounded, deterministic,
  // does not search all layouts or model real walls/columns/doors.
  const byWidth = parts.slice().sort((a, b) => b.widthMm - a.widthMm || b.depthMm - a.depthMm);
  const groups: [Row[], Row[]] = [[], []];
  const widths = [0, 0];
  for (const piece of byWidth) {
    const index = widths[0] <= widths[1] ? 0 : 1;
    groups[index].push(piece);
    widths[index] += piece.widthMm + rules.equipmentGapMm;
  }
  if (groups[0].length && groups[1].length) options.push(groups.map(row));
  const byDepth = parts.slice().sort((a, b) => (b.depthMm + b.rearMm) - (a.depthMm + a.rearMm) || b.widthMm - a.widthMm);
  for (const split of new Set([1, Math.floor(byDepth.length / 2)])) {
    options.push([row(byDepth.slice(0, split)), row(byDepth.slice(split))]);
  }
  return options;
};

const appendCopies = (target: Box[], box: Box, count: number): void => {
  for (let i = 0; i < count && target.length <= MAX_PACK_BOXES; i += 1) target.push(box);
};

/** Reserve rectangular, non-overlapping envelopes; zero occupancy is never a fallback. */
const fixtureBoxes = (config: EstimateConfig): Box[] | null => {
  const boxes: Box[] = [];
  const rules = config.spaceRules;
  if (rules.islandEndClearanceMm === null) return null;
  for (const f of config.fixtures) {
    if (f.quantity === null) return null;
    if (f.kind === 'mobilePayment') continue; // digitally provided, no separate fixture footprint
    if (f.footprint === null) return null;
    appendCopies(boxes, f.kind === 'table' ? {
      widthMm: f.footprint.widthMm + 2 * rules.islandEndClearanceMm,
      depthMm: f.footprint.depthMm + 2 * rules.islandAisleMm,
      rotate: true,
    } : { ...f.footprint, rotate: true }, f.quantity);
  }
  if (boxes.length > MAX_PACK_BOXES) return null;
  return boxes.sort((a, b) => area(b) - area(a) || Math.max(b.depthMm, b.widthMm) - Math.max(a.depthMm, a.widthMm));
};

/** Snapshot kept only within one synchronous calculation (never retained across config edits). */
export const prepareSpace = (input: Pick<ConfigurationInput, 'areaPing' | 'shape'>, config: EstimateConfig) => {
  const space = siteEnvelope(input);
  const boxes = fixtureBoxes(config);
  return {
    space, boxes, fixtureArea: boxes?.reduce((sum, box) => sum + area(box), 0) ?? 0,
    rooms: orientations({ widthMm: space.longMm, depthMm: space.shortMm }, true),
    roomArea: space.shortMm * space.longMm,
  };
};
export type PreparedSpace = ReturnType<typeof prepareSpace>;

// Place into disjoint free rectangles; choose the tightest containing rectangle first.
// Use two guillotine splits to avoid a single brittle packing direction.
const fitsBoxes = (boxes: Box[], empty: Room[], splitAlongWidth: boolean): boolean => {
  const free = empty.filter((r) => r.widthMm > 0 && r.depthMm > 0);
  for (const box of boxes) {
    let choice: { index: number; w: number; d: number; score: number } | null = null;
    for (let index = 0; index < free.length; index += 1) {
      const f = free[index];
      for (const b of orientations(box, box.rotate)) {
        if (b.widthMm > f.widthMm || b.depthMm > f.depthMm) continue;
        const score = area(f) - area(b);
        if (choice === null || score < choice.score) choice = { index, w: b.widthMm, d: b.depthMm, score };
      }
    }
    if (!choice) return false;
    const { w, d } = choice;
    const [f] = free.splice(choice.index, 1);
    const rest = splitAlongWidth ? [
      { widthMm: f.widthMm - w, depthMm: f.depthMm }, { widthMm: w, depthMm: f.depthMm - d },
    ] : [
      { widthMm: f.widthMm - w, depthMm: d }, { widthMm: f.widthMm, depthMm: f.depthMm - d },
    ];
    free.push(...rest.filter((r) => r.widthMm > 0 && r.depthMm > 0));
  }
  return true;
};

const fitsRoom = (room: Room, bank: Room, boxes: Box[]): boolean => {
  if (bank.widthMm > room.widthMm || bank.depthMm > room.depthMm) return false;
  const subdivisions: Room[][] = [
    [
      { widthMm: room.widthMm - bank.widthMm, depthMm: room.depthMm },
      { widthMm: bank.widthMm, depthMm: room.depthMm - bank.depthMm },
    ],
    [
      { widthMm: room.widthMm - bank.widthMm, depthMm: bank.depthMm },
      { widthMm: room.widthMm, depthMm: room.depthMm - bank.depthMm },
    ],
  ];
  return subdivisions.some((cuts) => fitsBoxes(boxes, cuts, true) || fitsBoxes(boxes, cuts, false));
};

/**
 * Necessary bounds from already-known dimensions, regardless of missing geometry.
 * This only disproves a configuration under the selected rectangular model.
 * Unmeasured occupancy is omitted from the lower bound, never treated as a valid zero-size fixture.
 */
export const knownSpaceConflicts = (input: ConfigurationInput, config: EstimateConfig, selected: Selected, tank: Tank | null,
  { shortMm, longMm }: Pick<SpaceResult, 'shortMm' | 'longMm'> = siteEnvelope(input)): string[] => {
  const rules = config.spaceRules;
  const reasons: string[] = [];
  const doorBay = Math.max(rules.serviceDoorMm, rules.singleAisleMm);
  let minOccupiedMm2 = 0;
  let knownWidthsMm = 0;
  let knownCount = 0;
  for (const { spec, quantity } of selected) {
    const rear = Math.max(rules.serviceMm, spec.serviceClearanceMm ?? rules.serviceMm);
    // Even when depth is missing, the known rear and aisle may alone exceed the short side.
    const clearancesOnly = rear + rules.singleAisleMm;
    const minimumShort = spec.dimensions ? clearancesOnly + spec.dimensions.depthMm : clearancesOnly;
    if (shortMm < minimumShort) reasons.push(`${spec.model} 依現有規格推估短邊不足（至少約 ${(minimumShort / 1000).toFixed(2)} 公尺）`);
    if (!spec.dimensions) continue;
    const { widthMm, depthMm } = spec.dimensions;
    if (widthMm + doorBay > longMm) reasons.push(`${spec.model} 寬度加維修通道超過推估可用長邊`);
    knownCount += quantity;
    knownWidthsMm += widthMm * quantity;
    minOccupiedMm2 += widthMm * depthMm * quantity;
  }
  if (knownCount && knownWidthsMm + Math.max(0, knownCount - 2) * rules.equipmentGapMm > 2 * Math.max(0, longMm - doorBay)) {
    reasons.push('僅已知的設備寬度與最小相鄰間隙，即已超過兩排可用長度');
  }
  const reserve = (box: Footprint, quantityLowerBound: number, name: string): void => {
    if (Math.min(box.widthMm, box.depthMm) > shortMm || Math.max(box.widthMm, box.depthMm) > longMm) {
      reasons.push(`${name} 已知最小預留尺寸超過推估店面邊長`);
    }
    minOccupiedMm2 += area(box) * quantityLowerBound;
  };
  for (const f of config.fixtures) {
    if (f.kind === 'mobilePayment') continue;
    // Each necessary physical fixture has at least one unit; exact counts can still be pending.
    const quantityLowerBound = f.quantity ?? 1;
    if (f.kind === 'table') {
      reserve({
        widthMm: (f.footprint?.widthMm ?? 1400) + 2 * (rules.islandEndClearanceMm ?? 750),
        depthMm: (f.footprint?.depthMm ?? 900) + 2 * rules.islandAisleMm,
      }, quantityLowerBound, '中島摺衣桌及四側必要通行');
    } else if (f.footprint) reserve(f.footprint, quantityLowerBound, `必要設施 ${f.kind}`);
  }
  if (input.waterTowerLocation === 'indoor' && tank?.footprint) reserve(tank.footprint, 1, '室內水塔及預留清距');
  if (minOccupiedMm2 > shortMm * longMm) {
    reasons.push('已知設備與必要設施的最小占位總和已超過推估可配置面積，尚未計未確認占位');
  }
  return reasons;
};

export const validateSpace = (input: ConfigurationInput, config: EstimateConfig, selected: Selected, tank: Tank,
  prepared = prepareSpace(input, config)) => {
  const { space, boxes, fixtureArea, rooms, roomArea } = prepared;
  const rules = config.spaceRules;
  const conflicts = knownSpaceConflicts(input, config, selected, tank, space);
  if (conflicts.length) return { state: 'invalid' as const, reasons: conflicts, space };
  const arrangements = rowsFor(selected, rules);
  if (!arrangements.length) return { state: 'pending' as const, reasons: ['設備尺寸或維修清距待確認'], space };
  if (boxes === null) return { state: 'pending' as const, reasons: ['必要設施尺寸、數量或中島端部清距待確認'], space };
  if (tank.footprint === null) return { state: 'pending' as const, reasons: ['水塔（含配件及清距）尺寸待確認'], space };
  const minimumWidth = Math.max(...arrangements[0].map((r) => r.depthMm + r.rearMm + rules.singleAisleMm));
  if (space.shortMm < minimumWidth) {
    return { state: 'invalid' as const, reasons: [`推估短邊不足（至少約 ${(minimumWidth / 1000).toFixed(2)} 公尺）；請調整格局、設備或坪數`], space };
  }
  const tankOptions = input.waterTowerLocation === 'indoor' ? orientations(tank.footprint, true) : [null];
  let best: SpaceResult | null = null;
  for (const rows of arrangements) {
    const rowDepth = rows.reduce((sum, r) => sum + r.depthMm + r.rearMm, 0);
    const sharedAisle = rows.length === 1 ? rules.singleAisleMm : rules.doubleAisleMm;
    // Dedicated cross-aisle grants an unobstructed end opening to each rear service strip.
    const doorBay = Math.max(rules.serviceDoorMm, rules.singleAisleMm);
    for (const tankBox of tankOptions) {
      for (let tankRow = 0; tankRow < (tankBox ? rows.length : 1); tankRow += 1) {
        // Tank extends a rear strip at one end, beside a distinct kept-open service passage,
        // rather than taking a second area deduction or consuming the shared walkway.
        const bank = {
          widthMm: Math.max(...rows.map((r, i) => r.widthMm + (tankBox && tankRow === i ? tankBox.widthMm : 0))) + doorBay,
          depthMm: rowDepth + sharedAisle + (tankBox?.depthMm ?? 0),
        };
        const occupied = fixtureArea + area(bank);
        if (occupied > roomArea || (best?.occupiedM2 !== null && best?.occupiedM2 !== undefined && best.occupiedM2 * 1e6 <= occupied)) continue;
        if (rooms.some((room) => fitsRoom(room, bank, boxes))) {
          best = { ...space, layout: rows.length === 1 ? 'single' : 'double', occupiedM2: occupied / 1e6 };
        }
      }
    }
  }
  return best ? { state: 'ok' as const, reasons: [], space: best } : {
    state: 'invalid' as const,
    reasons: ['推估無法同時保留設備操作、維修門、中島、必要設施及水塔空間；請調整排列方向、設備或坪數'],
    space,
  };
};
