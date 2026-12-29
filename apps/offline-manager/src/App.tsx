import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import type { EstimateConfig } from '@laundrylaunch/estimate-core';
import {
  at, checkEditor, compareEditor, formatUnvalidated, initialText, maxBytes, parseWorkspace, stringify,
  toEditingDraft, updateEditorField, workspaceKey, type EditorCheck, type FieldPath,
} from './config-editor.ts';
import {
  BrandingSection, DecorationSection, EquipmentSection, PricingSection, RegionsSection, RulesSection, SpaceSection,
} from './manager-fields.tsx';
import { ManagerTrial } from './ManagerTrial.tsx';
import { ManagerReadiness } from './ManagerReadiness.tsx';

const sections = [
  ['equipment', '設備'], ['pricing', '工種與計價'], ['regions', '區域'], ['decoration', '裝潢'],
  ['space', '空間／設施／水塔'], ['branding', '品牌與聯絡'], ['rules', '推薦／稅與取整'],
  ['validation', '驗證與差異'], ['trial', '內部試算'],
] as const;
type Section = typeof sections[number][0];

interface Workspace { current: unknown; baseline: EstimateConfig; notice: string; revision: number }

const emptyConfig = (): EstimateConfig => JSON.parse(initialText()) as EstimateConfig;
const restore = (): Workspace => {
  const draft = emptyConfig();
  try {
    const restored = parseWorkspace(window.localStorage.getItem(workspaceKey));
    if (restored?.ok) return { current: restored.config, baseline: restored.config, revision: 0,
      notice: '已載入先前儲存在這個瀏覽器的設定。請另下載備份。' };
    return { current: draft, baseline: draft, revision: 0, notice: restored
      ? '舊的本機設定不相容，已顯示新草稿。原資料尚未覆寫，請用先前 JSON 備份核對後重建。' : '' };
  } catch {
    return { current: draft, baseline: draft, revision: 0, notice: '本機儲存無法讀取。可正常使用，請下載 JSON 保留設定。' };
  }
};

const FileName = (config: EstimateConfig) => config.configVersion.replace(/[^A-Za-z0-9_.-]/g, '-').slice(0, 64) || 'local';
const statusText = (value: unknown) => value === 'production' ? '正式候選・唯讀' : value === 'test' ? '僅限測試' : '草稿・待確認';

const App = () => {
  const [workspace, setWorkspace] = useState<Workspace>(restore);
  const [section, setSection] = useState<Section>('equipment');
  const [report, setReport] = useState<EditorCheck | null>(null);
  const [announcement, setAnnouncement] = useState(workspace.notice);
  const [resetArmed, setResetArmed] = useState(false);
  const [importing, setImporting] = useState(false);
  const [pasted, setPasted] = useState('');
  const importToken = useRef(0);
  const objectUrls = useRef(new Set<string>());
  const timers = useRef(new Set<number>());
  const production = at(workspace.current, ['status']) === 'production';
  const difference = useMemo(() => compareEditor(workspace.baseline, workspace.current), [workspace.baseline, workspace.current]);

  useEffect(() => {
    const urlSet = objectUrls.current;
    const timerSet = timers.current;
    return () => {
      importToken.current += 1;
      for (const timer of timerSet) window.clearTimeout(timer);
      for (const url of urlSet) URL.revokeObjectURL(url);
      timerSet.clear();
      urlSet.clear();
    };
  }, []);

  const cancelImport = () => {
    importToken.current += 1;
    setImporting(false);
  };
  const update = (path: FieldPath, value: unknown) => {
    cancelImport();
    setResetArmed(false);
    setReport(null);
    setAnnouncement('');
    setWorkspace(old => {
      const current = updateEditorField(old.current, path, value);
      return current === old.current ? old : { ...old, current, revision: old.revision + 1 };
    });
  };
  const context = { config: workspace.current, update };

  const validate = (reveal = true) => {
    const result = checkEditor(formatUnvalidated(workspace.current));
    setReport(result);
    setAnnouncement('');
    if (reveal) setSection('validation');
    return result;
  };
  const replaceWithImport = (result: EditorCheck) => {
    setReport(result);
    if (result.ok) {
      setWorkspace(previous => ({ current: result.config, baseline: result.config, notice: '', revision: previous.revision + 1 }));
      setAnnouncement('匯入成功。已把此檔作為新的差異比較基準，未上傳或發布。');
      setPasted('');
    } else {
      setSection('validation');
      setAnnouncement('匯入未通過，原設定未變更。若是舊型號清單，保留備份並從目前 A 方案草稿逐項重核，不能自動換料。');
    }
  };
  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const field = event.currentTarget;
    const file = field.files?.[0];
    field.value = '';
    if (!file) return;
    const token = ++importToken.current;
    setResetArmed(false);
    setAnnouncement('');
    setReport(null);
    if (file.size > maxBytes) {
      setImporting(false);
      replaceWithImport({ ok: false, errors: ['檔案不得超過 512 KiB。'] });
      return;
    }
    setImporting(true);
    try {
      const contents = await file.text();
      if (token === importToken.current) replaceWithImport(checkEditor(contents));
    } catch {
      if (token === importToken.current) replaceWithImport({ ok: false, errors: ['無法讀取檔案。'] });
    } finally {
      if (token === importToken.current) setImporting(false);
    }
  };

  const download = (config: EstimateConfig, backup: boolean) => {
    try {
      const url = URL.createObjectURL(new Blob([stringify(config)], { type: 'application/json;charset=utf-8' }));
      objectUrls.current.add(url);
      const link = document.createElement('a');
      link.href = url;
      link.download = `laundrylaunch-${backup ? 'backup-' : ''}${config.status}-${FileName(config)}.json`;
      try {
        document.body.append(link);
        link.click();
        setAnnouncement(backup ? '已觸發差異基準備份下載。' : '已觸發本機設定下載，未上傳或發布。');
      } finally {
        link.remove();
        const timer = window.setTimeout(() => {
          URL.revokeObjectURL(url);
          objectUrls.current.delete(url);
          timers.current.delete(timer);
        }, 1000);
        timers.current.add(timer);
      }
    } catch {
      setAnnouncement('瀏覽器阻擋下載。請從驗證頁複製已驗證 JSON，另存為檔案。');
      setSection('validation');
    }
  };

  const exportCurrent = () => {
    const checked = validate(false);
    if (checked.ok) download(checked.config, false);
    else setSection('validation');
  };
  const saveLocal = () => {
    const result = validate(false);
    if (!result.ok) {
      setSection('validation');
      setAnnouncement('有欄位尚未通過驗證，因此未覆寫本機已存設定。');
      return;
    }
    try {
      window.localStorage.setItem(workspaceKey, stringify(result.config));
      setAnnouncement('已存到這個瀏覽器。file:// 儲存可能失效，請另備份。');
    } catch {
      setAnnouncement('這個瀏覽器允許開啟工具，但無法儲存設定。請下載設定檔備份。');
    }
  };
  const reset = () => {
    if (!resetArmed) {
      setResetArmed(true);
      return;
    }
    cancelImport();
    const draft = emptyConfig();
    setWorkspace(previous => ({ current: draft, baseline: draft, notice: '', revision: previous.revision + 1 }));
    setResetArmed(false);
    setReport(null);
    setAnnouncement('已重設目前頁面為 A 方案草稿，沒有覆寫之前存在瀏覽器的資料。');
    setSection('equipment');
  };
  const copyForEditing = () => {
    cancelImport();
    const result = checkEditor(formatUnvalidated(workspace.current));
    if (!result.ok) return;
    setReport(null);
    setWorkspace(previous => ({ ...previous, current: toEditingDraft(result.config), revision: previous.revision + 1 }));
    setAnnouncement('已複製為可編輯草稿，發布核准與案例校正未沿用。');
  };

  const panels = {
    equipment: <EquipmentSection context={context} />,
    pricing: <PricingSection context={context} />,
    regions: <RegionsSection context={context} />,
    decoration: <DecorationSection context={context} />,
    space: <SpaceSection context={context} />,
    branding: <BrandingSection context={context} />,
    rules: <RulesSection context={context} />,
    trial: <ManagerTrial config={workspace.current} workspaceRevision={workspace.revision} />,
    validation: <>
      <button type="button" className="btn btn-dark" onClick={() => validate()} data-qa="manager-validate-current">驗證目前設定</button>
      {report?.ok && <details className="manager-card manager-json">
        <summary>顯示通過驗證的 JSON</summary>
        <textarea className="form-control" aria-label="已驗證 JSON" readOnly value={stringify(report.config)} rows={8} />
      </details>}
      <ManagerReadiness config={workspace.current} goTo={setSection} />
      <section className="manager-diff" aria-labelledby="manager-diff-heading" data-qa="manager-diff">
        <h3 id="manager-diff-heading">與已載入基準的差異</h3>
        <p>{difference.count ? `有 ${difference.count} 個欄位變動。` : '目前沒有差異。'}</p>
        {difference.count > 0 && <table className="table manager-table">
          <thead><tr><th scope="col">欄位</th><th scope="col">基準</th><th scope="col">目前</th></tr></thead>
          <tbody>{difference.items.map(item => <tr key={item.path}><th scope="row">{item.path}</th><td>{item.before}</td><td>{item.after}</td></tr>)}</tbody>
        </table>}
        {difference.count > difference.items.length && <p>其餘欄位請在下載的 JSON 設定比對。</p>}
      </section>
      <details className="manager-card manager-json">
        <summary>貼上 JSON（驗證後才取代目前設定）</summary>
        <textarea className="form-control" aria-label="貼上 JSON 設定" value={pasted} rows={6} maxLength={maxBytes}
          onChange={event => setPasted(event.currentTarget.value)} data-qa="manager-json-input" />
        <button type="button" className="btn btn-outline-secondary" disabled={!pasted.trim()} data-qa="manager-json-import"
          onClick={() => { cancelImport(); replaceWithImport(checkEditor(pasted)); }}>驗證並匯入</button>
      </details>
    </>,
  };

  return (
    <main className="manager" data-laundrylaunch-offline-editor data-qa="offline-manager">
      <header className="manager__headline">
        <p className="manager__eyebrow">LAUNDRYLAUNCH / LOCAL WORKBENCH</p>
        <h1>離線估價管理工作台</h1>
        <p>離線設定 JSON 編輯器與資料驗證。只在本機運算，不上傳或發布。</p>
        <div className="manager-buttons">
          <span className="manager-pill">{statusText(at(workspace.current, ['status']))}</span>
          <span className="manager-pill">{String(at(workspace.current, ['configVersion']) ?? '版本待填')}</span>
          <span className="manager-pill">{difference.count} 欄位編輯</span>
        </div>
      </header>
      <aside className="manager-notice" aria-label="資料安全提醒">
        <strong>非正式發布工具。</strong> 請勿填入進貨成本、利潤、客戶資料或金鑰。留空表示待確認；不把未知當作 0。
      </aside>
      <div className="manager__shell">
        <nav className="manager__nav" aria-label="工作台區段">
          {sections.map(([id, label], index) => <button key={id} type="button" className="manager__nav-button"
            data-qa={`manager-tab-${id}`} aria-current={section === id ? 'true' : undefined} onClick={() => setSection(id)}>
            <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>{label}
          </button>)}
        </nav>
        <div className="manager__main">
          <div className="manager__actions">
            <label className="manager__import"><span>匯入設定 JSON</span>
              <input className="form-control" type="file" accept="application/json,.json" onChange={importFile} data-qa="manager-import" />
            </label>
            <div className="manager-buttons">
              <button type="button" className="btn btn-outline-secondary" onClick={() => validate()} data-qa="manager-validate">驗證與比對</button>
              <button type="button" className="btn btn-outline-secondary" onClick={saveLocal} data-qa="manager-save">儲存至此瀏覽器</button>
              <button type="button" className="btn btn-outline-secondary" onClick={() => download(workspace.baseline, true)} data-qa="manager-backup">備份載入基準</button>
              <button type="button" className="btn btn-dark" onClick={exportCurrent} data-qa="manager-export">匯出目前設定</button>
            </div>
          </div>
          <div className="manager__status" role="status" aria-live="polite" data-qa="manager-status">
            {importing && <p>正在本機讀取檔案…</p>}
            {announcement && <p>{announcement}</p>}
            {report?.ok && <p>Schema 驗證通過：{report.description}、{report.config.equipment.length} 款設備。這不代表正式發布核准。</p>}
          </div>
          {report && !report.ok && <div className="manager__errors" role="alert" data-qa="manager-errors">
            <strong>驗證未通過（{report.errors.length} 項）</strong>
            <ul>{report.errors.slice(0, 24).map((error, index) => <li key={index}>{error}</li>)}</ul>
            {report.errors.length > 24 && <p>先修正以上項目，再重新驗證。</p>}
          </div>}
          {production && <div className="manager-notice">
            <p>此設定通過格式驗證，但正式候選在工作台為唯讀。編輯須另建草稿。</p>
            <button type="button" className="btn btn-outline-secondary" onClick={copyForEditing} data-qa="manager-edit-copy">複製為編輯草稿</button>
          </div>}
          <section className="manager__panel" aria-labelledby="manager-panel-title">
            <h2 id="manager-panel-title">{sections.find(([id]) => id === section)?.[1]}</h2>
            {section === 'validation' || section === 'trial' ? panels[section] :
              <fieldset disabled={production} className="manager__fieldset">{panels[section]}</fieldset>}
          </section>
        </div>
      </div>
      <footer className="manager__footer">
        <span>保留 JSON 備份。瀏覽器的本機儲存不保證跨位置或跨裝置可用。</span>
        <div className="manager-buttons">
          <button type="button" className="btn btn-outline-secondary btn-sm" data-qa="manager-reset" onClick={reset}>
            {resetArmed ? '確定重設目前編輯' : '重設為 A 方案草稿'}
          </button>
          {resetArmed && <button type="button" className="btn btn-link btn-sm" onClick={() => setResetArmed(false)}>取消</button>}
        </div>
      </footer>
    </main>
  );
};

export default App;
