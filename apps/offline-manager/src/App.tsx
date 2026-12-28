import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { checkEditor, initialText, maxBytes, stringify, type EditorCheck } from './config-editor.ts';

const App = () => {
  const [raw, setRaw] = useState(initialText);
  const [report, setReport] = useState<EditorCheck | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [resetArmed, setResetArmed] = useState(false);
  const [importing, setImporting] = useState(false);
  const importToken = useRef(0);
  const objectUrls = useRef(new Set<string>());
  const timers = useRef(new Set<number>());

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

  const validate = () => {
    const result = checkEditor(raw);
    setReport(result);
    setAnnouncement('');
    return result;
  };

  const changeText = (event: ChangeEvent<HTMLTextAreaElement>) => {
    importToken.current += 1;
    setImporting(false);
    setRaw(event.target.value);
    setReport(null);
    setAnnouncement('');
    setResetArmed(false);
  };

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const token = ++importToken.current;
    setResetArmed(false);
    setAnnouncement('');
    setReport(null);
    if (file.size > maxBytes) {
      setImporting(false);
      setReport({ ok: false, errors: ['檔案不得超過 512 KiB，原設定未變更。'] });
      return;
    }
    setImporting(true);
    try {
      const contents = await file.text();
      if (token !== importToken.current) return;
      const result = checkEditor(contents);
      setReport(result);
      if (result.ok) {
        setRaw(stringify(result.config));
        setAnnouncement('匯入成功。僅修改目前頁面的設定。');
      } else {
        setAnnouncement('匯入未通過，原設定未變更。');
      }
    } catch {
      if (token === importToken.current) {
        setReport({ ok: false, errors: ['無法讀取檔案，原設定未變更。'] });
      }
    } finally {
      if (token === importToken.current) setImporting(false);
    }
  };

  const format = () => {
    const result = validate();
    if (!result.ok) return;
    setRaw(stringify(result.config));
    setAnnouncement('已格式化設定。');
  };

  const exportFile = () => {
    const result = validate();
    if (!result.ok) return;
    const version = result.config.configVersion.replace(/[^A-Za-z0-9_.-]/g, '-').slice(0, 64) || 'local';
    const url = URL.createObjectURL(new Blob([stringify(result.config)], { type: 'application/json;charset=utf-8' }));
    objectUrls.current.add(url);
    const link = document.createElement('a');
    link.href = url;
    link.download = `laundrylaunch-${result.config.status}-${version}.json`;
    try {
      document.body.append(link);
      link.click();
      setAnnouncement('已觸發本機 JSON 下載，未上傳或發布。');
    } finally {
      link.remove();
      const timer = window.setTimeout(() => {
        URL.revokeObjectURL(url);
        objectUrls.current.delete(url);
        timers.current.delete(timer);
      }, 1000);
      timers.current.add(timer);
    }
  };

  const reset = () => {
    if (!resetArmed) return setResetArmed(true);
    importToken.current += 1;
    setImporting(false);
    setRaw(initialText());
    setResetArmed(false);
    setReport(null);
    setAnnouncement('已重設為未填價格的草稿。');
  };

  return (
    <main className="container manager" data-laundrylaunch-offline-editor>
      <header className="manager__headline">
        <p className="manager__eyebrow">LAUNDRYLAUNCH / OFFLINE</p>
        <h1>離線設定 JSON 編輯器</h1>
        <p>讀取、驗證及匯出估價設定。此工具不會連線、上傳或自動發布資料。</p>
      </header>
      <section className="manager__panel" aria-labelledby="config-heading">
        <h2 id="config-heading">設定草稿</h2>
        <p id="editor-help">草稿中的未知量保留為 <code>null</code>。請勿填入進貨成本、密鑰、客戶資訊或其他未授權公開的資料；公開網站設定可被讀取。</p>
        <div className="manager__import">
          <label className="form-label" htmlFor="file-import">匯入並取代目前設定（JSON，最多 512 KiB）</label>
          <input id="file-import" className="form-control" type="file" accept=".json,application/json" onChange={importFile} />
        </div>
        <label className="form-label" htmlFor="config-editor">編輯 JSON</label>
        <textarea
          id="config-editor"
          className="form-control manager__editor"
          aria-describedby="editor-help"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          value={raw}
          onChange={changeText}
        />
        <div className="manager__toolbar">
          <button className="btn btn-dark" type="button" disabled={importing} onClick={validate}>驗證設定</button>
          <button className="btn btn-outline-dark" type="button" disabled={importing} onClick={format}>格式化</button>
          <button className="btn btn-outline-dark" type="button" disabled={importing} onClick={exportFile}>匯出已驗證 JSON</button>
          <button className="btn btn-outline-secondary" type="button" onClick={reset}>{resetArmed ? '確定捨棄編輯並重設' : '重設草稿'}</button>
          {resetArmed && <button className="btn btn-link" type="button" onClick={() => setResetArmed(false)}>取消</button>}
        </div>
        <div role="status" aria-live="polite" className="manager__status">
          {importing && <p>正在本機讀取設定…</p>}
          {announcement && <p>{announcement}</p>}
          {report?.ok && <p>資料格式通過：{report.description}、{report.config.configVersion}、{report.config.equipment.length} 款設備。這不代表正式報價或發布已核准。</p>}
        </div>
        {report && !report.ok && (
          <div className="manager__errors" role="alert">
            <p>驗證未通過（{report.errors.length} 項）。</p>
            <ul>{report.errors.slice(0, 20).map((message, i) => <li key={`${i}:${message}`}>{message}</li>)}</ul>
            {report.errors.length > 20 && <p>另有 {report.errors.length - 20} 項，請先修正以上問題再驗證。</p>}
          </div>
        )}
      </section>
      <footer>本批支援 JSON 基礎管理。正式設定仍須公司審查、案例校正、素材核准及獨立發布檢查。</footer>
    </main>
  );
};

export default App;
