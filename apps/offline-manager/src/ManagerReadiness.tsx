import { collectReadiness, type ReadinessSection } from './manager-readiness.ts';

const sections = {
  equipment: '設備', pricing: '工種與計價', decoration: '裝潢', space: '空間／設施／水塔',
  regions: '區域', branding: '品牌與聯絡', rules: '推薦／稅與取整',
};

export const ManagerReadiness = ({ config, goTo }: { config: unknown; goTo: (section: ReadinessSection) => void }) => {
  const groups = collectReadiness(config).map(group => ({
    ...group, rows: group.rows.filter(row => row.missing.length),
  }));
  const pendingModules = groups.filter(group => group.module && group.rows.length).length;
  return <section className="manager-readiness" aria-labelledby="manager-readiness-title" data-qa="manager-readiness">
    <h3 id="manager-readiness-title">估價資料缺口</h3>
    <p data-qa="manager-readiness-count"><strong>{pendingModules}／11</strong> 個計價模組還有待填或待核對項目。</p>
    <p className="manager-help">這是公司備齊各種案型的清單，不代表每案全部計費。欄位齊備仍須驗證格式、來源及發布核准；明確填 0 或選未稅不會被當成空值。</p>
    <div className="manager-cards">
      {groups.map(group => <details className="manager-card" key={group.id} data-qa={`manager-readiness-${group.id}`}>
        <summary><strong>{group.module ? `${String(group.module).padStart(2, '0')}｜` : ''}{group.title}</strong>
          <span className="manager-pill">{group.rows.length ? `${group.rows.length} 項待補` : '清單欄位已填'}</span>
        </summary>
        <div className="manager-card__body">
          {group.note && <p className="manager-help">{group.note}</p>}
          {group.rows.length > 0 && <ul className="manager-readiness__items">
            {group.rows.map((row, index) => <li key={index}><strong>{row.label}</strong>
              <span>{row.missing.join('、')}</span>
            </li>)}
          </ul>}
          <button type="button" className="btn btn-outline-secondary btn-sm" data-qa={`manager-readiness-open-${group.id}`}
            onClick={() => goTo(group.section)}>前往{sections[group.section]}</button>
        </div>
      </details>)}
    </div>
  </section>;
};
