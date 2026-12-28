import type { Equipment, EstimateConfig, EstimateInput, Money, Range, Tank, Utility, WorkRate } from './types.ts';
import { UTILITY_KEYS } from './validation.ts';

export type Selected = { spec: Equipment; quantity: number }[];

export const utilityCounts = (selected: Selected): Record<Utility, number> => ({
  electricity: selected.reduce((n, { spec, quantity }) => n + (spec.power ? quantity : 0), 0),
  water: selected.reduce((n, { spec, quantity }) => n + (spec.water ? quantity : 0), 0),
  drainage: selected.reduce((n, { spec, quantity }) => n + (spec.drainage ? quantity : 0), 0),
  exhaust: selected.reduce((n, { spec, quantity }) => n + (spec.exhaust ? quantity : 0), 0),
  gas: selected.reduce((n, { spec, quantity }) => n + (spec.gas ? quantity : 0), 0),
});

/** Only the explicitly tagged labor/transport share gets the regional coefficient. */
const charge = (rate: WorkRate, units: number, ping: number, factor: number): Money => {
  const base = Math.max(rate.minimum, rate.basic + rate.perUnit * units + rate.perPing * ping);
  return {
    amount: Math.max(rate.minimum, base * (1 + rate.regionalShare * (factor - 1))),
    taxIncluded: rate.taxIncluded,
  };
};

export const band = (totalCents: number): Range => {
  const step = 50_000;
  const denominator = step * 100 * 10;
  return {
    min: Math.floor(totalCents * 9 / denominator) * step,
    max: Math.ceil(totalCents * 11 / denominator) * step,
  };
};

/** Internal to the engine. Public UI receives only the final band, no line items. */
export const calculatePricing = (input: EstimateInput, config: EstimateConfig, selected: Selected, tank: Tank, multiplier: number) => {
  const reasons: string[] = [];
  const counts = utilityCounts(selected);
  let grossCents = 0;
  let netCents = 0;
  const ledger = (m: Money | null, quantity: number, name: string): void => {
    if (m === null) {
      reasons.push(`${name}價格待確認`);
      return;
    }
    const cents = Math.round(m.amount * quantity * 100);
    if (m.taxIncluded) grossCents += cents;
    else netCents += cents;
  };
  const work = (rate: WorkRate | null, name: string, count: number, area: number): void =>
    ledger(rate ? charge(rate, count, area, multiplier) : null, 1, name);

  // 1 設備；2 運輸基本安裝；3 裝潢；4–8 五種工程。
  for (const { spec, quantity } of selected) ledger(spec.price, quantity, spec.model);
  const physical = selected.reduce((n, row) => n + row.quantity, 0);
  work(config.pricing.transport, '運輸與基本安裝', physical, 0);
  work(config.decoration[input.decoration], '裝潢', 0, input.areaPing);
  for (const utility of UTILITY_KEYS) {
    if (counts[utility] > 0) work(config.pricing.utilities[utility], utility, counts[utility], input.areaPing);
  }
  // 9 水塔；10 必要設施；11 招牌。裝潢/工程管理不另計，拆除與選配排除。
  ledger(tank.price, 1, '水塔與加壓');
  for (const fixture of config.fixtures) {
    if (fixture.quantity === null) reasons.push(`必要設施 ${fixture.kind} 數量待確認`);
    else ledger(fixture.price, fixture.quantity, fixture.kind);
  }
  ledger(config.pricing.signage, 1, '招牌及品牌視覺');
  const tax = config.pricing.taxRate;
  if (tax === null) reasons.push('稅率待確認');
  if (reasons.length || tax === null) return { reasons, totalCents: null, range: null };
  // Charge tax exactly once, only on the aggregate amount excluding tax.
  const totalCents = grossCents + netCents + Math.round(netCents * tax);
  return { reasons, totalCents, range: band(totalCents) };
};
