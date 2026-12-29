import type { ReactNode } from 'react';
import { at, blankNumber, formatPath, type FieldPath } from './config-editor.ts';
import { fixtureNames, utilityNames } from './manager-readiness.ts';
import type { FixtureKind } from '@laundrylaunch/estimate-core';

type Choice = readonly [value: string, label: string];
export type ChangeField = (path: FieldPath, value: unknown) => void;
export interface FieldContext { config: unknown; update: ChangeField }

export const eqKindText = {
  washer: '單洗', dryer: '單烘', stackDryer: '雙層烘衣', washerDryer: '洗脫烘共用槽',
  stackWasherDryer: '下洗上烘（獨立洗／烘槽）',
};
const kindChoices: Choice[] = Object.entries(eqKindText);
const verificationChoices: Choice[] = [['pending', '待核'], ['verified', '已核對規格']];
const weightNames = {
  balance: '洗烘平衡', diversity: '機型多樣', service: '服務量', utilization: '空間使用',
  cost: '成本', utilities: '機電簡潔',
};
const spaceNames = {
  serviceMm: '機後維修清距', serviceDoorMm: '維修入口淨寬', singleAisleMm: '單排操作走道',
  doubleAisleMm: '雙排操作淨距', equipmentGapMm: '同排設備間隙', islandAisleMm: '中島側邊走道',
  islandEndClearanceMm: '中島端部清距',
};
const workRateBlank = {
  basic: null, perUnit: null, perPing: null, minimum: null, regionalShare: null, taxIncluded: null,
};
const moneyBlank = { amount: null, taxIncluded: null };
const widthDepthBlank = { widthMm: null, depthMm: null };

interface FieldProps {
  context: FieldContext;
  path: FieldPath;
  label: string;
  type?: 'number' | 'text' | 'date' | 'boolean' | 'choice' | 'read';
  values?: readonly Choice[];
  nullable?: boolean;
  min?: number;
  max?: number;
  step?: number | 'any';
  hint?: string;
}

const Field = ({
  context, path, label, type = 'text', values, nullable = false, min, max, step, hint,
}: FieldProps) => {
  const name = formatPath(path);
  const current = at(context.config, path);
  const shown = current === null || current === undefined ? '' : String(current);
  if (type === 'read') return <div className="manager-field"><span>{label}</span><strong>{shown || '待確認'}</strong></div>;
  const choices = type === 'boolean' ? values ?? [['true', '是'], ['false', '否']] : values;
  const attrs = { id: name, 'data-qa': `manager-field-${name}`, 'aria-describedby': hint ? `${name}-hint` : undefined };
  return <label htmlFor={name} className="manager-field">
    <span>{label}</span>
    {choices
      ? <select {...attrs} value={shown} className="form-select" onChange={event => {
          const value = event.currentTarget.value;
          context.update(path, value === '' ? null : type === 'boolean' ? value === 'true' : value);
        }}>
          {(nullable || !shown) && <option value="">待確認</option>}
          {choices.map(([value, title]) => <option value={value} key={value}>{title}</option>)}
        </select>
      : <input {...attrs} className="form-control" type={type} value={shown} min={min} max={max} step={step}
          placeholder={nullable ? '待確認' : undefined} maxLength={type === 'text' ? 300 : undefined}
          onChange={event => {
            const text = event.currentTarget.value;
            context.update(path, type === 'number' ? blankNumber(text) : text === '' && nullable ? null : text);
          }} />}
    {hint && <small id={`${name}-hint`}>{hint}</small>}
  </label>;
};

const list = (context: FieldContext, key: string): unknown[] => {
  const value = at(context.config, [key]);
  return Array.isArray(value) ? value : [];
};
const str = (value: unknown): string => typeof value === 'string' || typeof value === 'number' ? String(value) : '待確認';
const area = (children: ReactNode) => <div className="manager-fields">{children}</div>;
const fieldFor = (context: FieldContext, path: FieldPath, label: string, props: Partial<Omit<FieldProps, 'context' | 'path' | 'label'>> = {}) =>
  <Field key={formatPath(path)} context={context} path={path} label={label} {...props} />;
const num = (context: FieldContext, path: FieldPath, label: string, nullable = true, min = 0, step: number | 'any' = 1, max?: number) =>
  fieldFor(context, path, label, { type: 'number', nullable, min, step, max });
const bool = (context: FieldContext, path: FieldPath, label: string, nullable = false) =>
  fieldFor(context, path, label, { type: 'boolean', nullable });

const OptionalGroup = ({ context, path, label, empty, hint, children }: {
  context: FieldContext; path: FieldPath; label: string; empty: Record<string, unknown>; hint?: string; children: ReactNode;
}) => {
  const existing = at(context.config, path) !== null;
  const qa = formatPath(path);
  return <fieldset className="manager-group">
    <legend>{label}</legend>
    {hint && <p className="manager-help">{hint}</p>}
    {existing
      ? <>{children}<button type="button" className="btn btn-outline-secondary btn-sm" data-qa={`manager-clear-${qa}`}
          onClick={() => context.update(path, null)}>清除，設回待確認</button></>
      : <div className="manager-placeholder"><span>待確認</span><button type="button" className="btn btn-outline-secondary btn-sm"
          data-qa={`manager-add-${qa}`} onClick={() => context.update(path, { ...empty })}>開始填寫</button></div>}
  </fieldset>;
};

const taxBasis = (context: FieldContext, path: FieldPath) =>
  fieldFor(context, path, '含稅口徑', {
    type: 'boolean', nullable: true, values: [['true', '含稅金額'], ['false', '未稅金額']],
    hint: '未稅金額依核定稅率加稅；已含稅不再加。',
  });

const Price = ({ context, path, label, unit, hint }: {
  context: FieldContext; path: FieldPath; label: string; unit: '台' | '案' | '組' | '件或套'; hint?: string;
}) => <OptionalGroup context={context} path={path} label={label} empty={moneyBlank} hint={hint}>
  {area(<>{num(context, [...path, 'amount'], `金額（NT$／${unit}）`, true, 0, 1, 100_000_000)}
    {taxBasis(context, [...path, 'taxIncluded'])}</>)}
</OptionalGroup>;

const Dimension = ({ context, path, height = false, label }: {
  context: FieldContext; path: FieldPath; height?: boolean; label: string;
}) => <OptionalGroup context={context} path={path} label={label}
      empty={{ ...widthDepthBlank, ...(height ? { heightMm: null } : {}) }}>
    {area(<>{num(context, [...path, 'widthMm'], '寬（mm）', true, 1)}
      {num(context, [...path, 'depthMm'], '深（mm）', true, 1)}
      {height && num(context, [...path, 'heightMm'], '高（mm）', true, 1)}</>)}
  </OptionalGroup>;

const Rate = ({ context, path, label }: { context: FieldContext; path: FieldPath; label: string }) => {
  const perUnit = path[0] !== 'decoration';
  const perPing = path[1] !== 'transport';
  const scope = !perPing ? '每案基本出車＋每實體台費，不按坪數。已包含於其他核定費目者不要重複計價。'
    : !perUnit ? '每案基本費＋每實坪增量，不按設備台數；只列此方案的裝潢範圍。'
      : '只有需要此工種才按基本費、適用實體台數與實坪計費。不按洗烘槽數。';
  return <OptionalGroup context={context} path={path} label={label} hint={scope}
      empty={{ ...workRateBlank, ...(!perUnit ? { perUnit: 0 } : {}), ...(!perPing ? { perPing: 0 } : {}) }}>
    {area(<>
      {num(context, [...path, 'basic'], '基本費（NT$／案）')}
      {perUnit ? num(context, [...path, 'perUnit'], '適用實體台數增量（NT$／台）')
        : fieldFor(context, [...path, 'perUnit'], '不按設備計價', { type: 'read' })}
      {perPing ? num(context, [...path, 'perPing'], '實際可用面積增量（NT$／坪）')
        : fieldFor(context, [...path, 'perPing'], '不按坪數計價', { type: 'read' })}
      {fieldFor(context, [...path, 'minimum'], '最低費用（NT$／案）', {
        type: 'number', min: 0, step: 1, nullable: true, hint: '適用時至少收此金額，不是另外加一筆。',
      })}
      {fieldFor(context, [...path, 'regionalShare'], '人工／運輸區域適用比（0–1）', {
        type: 'number', min: 0, max: 1, step: 'any', nullable: true, hint: '只填適用區域係數的成本占比，不填縣市係數本身。',
      })}
      {taxBasis(context, [...path, 'taxIncluded'])}
    </>)}
  </OptionalGroup>;
};

const GasTypes = ({ context, path }: { context: FieldContext; path: FieldPath }) => {
  const gasTypes = at(context.config, path);
  const current: unknown[] = Array.isArray(gasTypes) ? gasTypes : [];
  const qa = formatPath(path);
  return <fieldset className="manager-group">
    <legend>相容氣種</legend>
    <p className="manager-help">待確認和已確認不使用任何氣種不同。</p>
    <div className="manager-buttons">
      {([['natural', '天然氣'], ['lpg', '桶裝瓦斯']] as const).map(([id, label]) =>
        <label key={id} className="manager-check">
          <input type="checkbox" checked={current.includes(id)} data-qa={`manager-field-${qa}-${id}`}
            onChange={event => context.update(path, event.currentTarget.checked
              ? [...current, id] : current.filter(value => value !== id))} />{label}
        </label>,
      )}
      <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => context.update(path, null)}>設為待確認</button>
      <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => context.update(path, [])}>確認無氣種</button>
    </div>
    <small>{gasTypes === null ? '目前：待確認' : current.length === 0 ? '目前：確認無相容氣種' : '目前：所勾選的氣種'}</small>
  </fieldset>;
};

export const EquipmentSection = ({ context }: { context: FieldContext }) => <>
  <p className="manager-help">型號名稱採 A 方案；設備分類僅用於草稿演算。尺寸、能源、配件、照片權利和價格待核實。</p>
  <div className="manager-cards">
    {list(context, 'equipment').map((equipment, index) => {
      const path = ['equipment', index] as const;
      const id = str(at(equipment, ['id']));
      const name = str(at(equipment, ['model']));
      const brand = str(at(equipment, ['brand']));
      return <details key={id} className="manager-card" open={index === 0 || undefined} data-qa={`manager-equipment-${id}`}>
        <summary><span><strong>{name}</strong> {brand}</span><span className="manager-pill">
          {at(equipment, ['verification']) === 'verified' ? '規格已核對' : '規格待核'}</span></summary>
        <div className="manager-card__body">
          {area(<>
            {fieldFor(context, [...path, 'id'], '固定識別碼', { type: 'read' })}
            {fieldFor(context, [...path, 'model'], '機型名稱')}
            {fieldFor(context, [...path, 'brand'], '品牌')}
            {fieldFor(context, [...path, 'kind'], '功能分類', { type: 'choice', values: kindChoices })}
            {bool(context, [...path, 'enabled'], '供估價選擇')}
            {fieldFor(context, [...path, 'verification'], '規格核對', { type: 'choice', values: verificationChoices })}
            {fieldFor(context, [...path, 'source'], '官方規格來源（HTTPS）', { nullable: true })}
            {num(context, [...path, 'washKg'], '洗衣容量（kg）', true, 0.1, 'any')}
            {num(context, [...path, 'dryKg'], '烘衣容量（kg）', true, 0.1, 'any')}
            {num(context, [...path, 'serviceClearanceMm'], '設備維修清距（mm）')}
            {bool(context, [...path, 'power'], '需電力工程', true)}
            {bool(context, [...path, 'water'], '需給水', true)}
            {bool(context, [...path, 'drainage'], '需排水', true)}
            {bool(context, [...path, 'exhaust'], '需排風', true)}
            {bool(context, [...path, 'gas'], '需瓦斯', true)}
            {fieldFor(context, [...path, 'photo'], '已取得權利的圖片相對路徑', { nullable: true, hint: '僅紀錄已核圖片路徑，不會讀取或下載圖片。' })}
            {bool(context, [...path, 'photoVerified'], '已核對照片與權利')}
          </>)}
          <Dimension context={context} path={[...path, 'dimensions']} height label="本地完整版本設備尺寸" />
          <GasTypes context={context} path={[...path, 'gasTypes']} />
          <Price context={context} path={[...path, 'price']} label="估價端設備單價（非進貨成本）" unit="台"
            hint="每台實體機組的估價端單價。單價不含另計的運送與基本安裝；若供應商只給包價，先確認拆分口徑，不自行猜扣或重複計價。" />
        </div>
      </details>;
    })}
  </div>
</>;

export const PricingSection = ({ context }: { context: FieldContext }) => <>
  <p className="manager-help">先確認每筆費用歸屬及含稅口徑。設備單價、運送與基本安裝、水塔整組、必要設施與機電不要重複計價。未知留空；核對確定不另收的欄位才填 0。</p>
  <Rate context={context} path={['pricing', 'transport']} label="運送及基本安裝" />
  {Object.entries(utilityNames).map(([key, label]) => <Rate key={key} context={context} path={['pricing', 'utilities', key]} label={label} />)}
  <Price context={context} path={['pricing', 'signage']} label="基本招牌及品牌視覺" unit="案"
    hint="三種裝潢方案共用同一筆預算；不另列設計管理費。" />
</>;

export const RegionsSection = ({ context }: { context: FieldContext }) => <>
  <p className="manager-help">係數只套用核定的人工／運輸比例。離島固定人工評估，不以 0 代替未知係數。</p>
  <table className="table manager-table">
    <thead><tr><th scope="col">縣市</th><th scope="col">評估方式</th><th scope="col">區域係數</th></tr></thead>
    <tbody>{list(context, 'region').map((region, index) => <tr key={str(at(region, ['county']))}>
      <th scope="row">{str(at(region, ['county']))}</th>
      <td>{bool(context, ['region', index, 'manual'], '人工評估')}</td>
      <td>{num(context, ['region', index, 'multiplier'], '係數', true, 0.1, 'any')}</td>
    </tr>)}</tbody>
  </table>
</>;

export const DecorationSection = ({ context }: { context: FieldContext }) => <>
  <p className="manager-help">裝潢僅基本費、坪數增量及最低費，不按設備台數或另計設計工程管理。</p>
  {(['A 潔白簡約', 'B 摩登質感', 'C 精品旗艦'] as const).map(label =>
    <Rate key={label} context={context} path={['decoration', label[0]]} label={label} />)}
</>;

export const SpaceSection = ({ context }: { context: FieldContext }) => <>
  <p className="manager-help">固定保守空間模型，4 種格局及 10% 面積容錯不在此改動。預檢通過不等於施工核可。</p>
  {area(Object.entries(spaceNames).map(([key, label]) =>
    num(context, ['spaceRules', key], `${label}（mm）`, key === 'islandEndClearanceMm', 1)))}
  <h3>必要附屬設施</h3>
  <div className="manager-cards">{list(context, 'fixtures').map((fixture, index) => {
    const kind = str(at(fixture, ['kind']));
    const path = ['fixtures', index] as const;
    return <details key={kind} className="manager-card">
      <summary>{fixtureNames[kind as FixtureKind] ?? kind}</summary>
      <div className="manager-card__body">
        {area(num(context, [...path, 'quantity'], '計價數量（件或套）', true, 1))}
        {kind !== 'mobilePayment' && <Dimension context={context} path={[...path, 'footprint']} label="占位" />}
        <Price context={context} path={[...path, 'price']} label="必要附屬設施單價" unit="件或套"
          hint="每件或每套價格，會乘上數量。若欄位已包含在裝潢或其他費目，不重列。" />
      </div>
    </details>;
  })}</div>
  <h3>水塔及加壓</h3>
  <div className="manager-cards">{list(context, 'tanks').map((tank, index) => {
    const tier = str(at(tank, ['tier']));
    const path = ['tanks', index] as const;
    return <details key={tier} className="manager-card">
      <summary>{tier === 'multi' ? '多組｜選填，未知走人工評估' : `${tier} L`}</summary>
      <div className="manager-card__body">
        <Dimension context={context} path={[...path, 'footprint']} label="預留占位（含清距及配件）" />
        <Price context={context} path={[...path, 'price']} label="水塔及加壓整組價" unit="組"
          hint="含核定基本配件與安裝，一個級距計一組；多組方案請填整體費用，不乘上水塔數量。" />
      </div>
    </details>;
  })}</div>
</>;

export const BrandingSection = ({ context }: { context: FieldContext }) => <>
  <p className="manager-help">僅記錄可公開欄位。填入資訊不代表已取得核准；編輯資料會撤回對應的核對標記。</p>
  <fieldset className="manager-group">
    <legend>品牌</legend>
    {area(<>
      {fieldFor(context, ['brand', 'name'], '公司核定品牌名稱', { nullable: true })}
      {fieldFor(context, ['brand', 'logo'], '授權 LOGO 相對路徑', { nullable: true })}
      {bool(context, ['brand', 'approved'], '已核對品牌素材')}
    </>)}
  </fieldset>
  <fieldset className="manager-group">
    <legend>聯絡方式</legend>
    {area(<>
      {fieldFor(context, ['contact', 'lineUrl'], '公司核定 LINE HTTPS 連結', { nullable: true })}
      {fieldFor(context, ['contact', 'telephone'], '公司核定電話', { nullable: true })}
      {bool(context, ['contact', 'approved'], '已核對聯繫方式')}
    </>)}
  </fieldset>
</>;

export const RulesSection = ({ context }: { context: FieldContext }) => <>
  <fieldset className="manager-group">
    <legend>設定版本</legend>
    {area(<>
      {fieldFor(context, ['schemaVersion'], 'Schema 版本', { type: 'read' })}
      {fieldFor(context, ['configVersion'], '設定識別版本')}
      {fieldFor(context, ['updatedAt'], '版本日期', { hint: '日期 YYYY-MM-DD 或有效 ISO 日期時間。' })}
      {fieldFor(context, ['status'], '用途', { type: 'choice', values: [['draft', '草稿'], ['test', '僅限測試']] })}
      {fieldFor(context, ['release', 'approved'], '公司發布核准（唯讀）', { type: 'read' })}
      {fieldFor(context, ['release', 'calibrated'], '現勘案例校正（唯讀）', { type: 'read' })}
    </>)}
    <p className="manager-help">此編輯工具不授權正式發布，正式核准需另外審查。試算不等於施工或正式報價。</p>
  </fieldset>
  <fieldset className="manager-group">
    <legend>智慧推薦評分</legend>
    {area(Object.entries(weightNames).map(([key, label]) => num(context, ['recommendation', key], label, false, 0, 'any', 100)))}
    <p className="manager-help">六個權重總和必須為 100。</p>
  </fieldset>
  <fieldset className="manager-group">
    <legend>稅及取整</legend>
    {area(num(context, ['pricing', 'taxRate'], '稅率比例（0–0.3）', true, 0, 'any', 0.3))}
    <p className="manager-help">核定稅率只套用未含稅部分。價格區間固定 ±10%，各向外取整到 5 萬；與空間的 10% 容錯無關。</p>
  </fieldset>
</>;
