// client.js
/**
 * xiaohongshu-tide 的客户端半边：左侧栏入口 + 「小红书潮」面板（7 个标签页）。
 * ============================================================================
 * 数据全部走宿主路由 /__xhs/*，面板自己不碰 cookie、不发浏览器请求。
 * 只用 React.createElement，不引第三方库、无外部资源、内联图标。
 * 版式参考（不抄代码）：顶部快捷开关、侧栏图标 + 大面板、XP/等级、风控横幅、深浅色跟主题。
 * 错误语义：getJson/postJson 只在 HTTP 非 2xx 或 ok===false&&error 时抛错；
 * 正常返回的 {ok:true,error:undefined} 不误判为失败；空响应/网络失败都有兜底展示。
 * ============================================================================
 */
window.__ModuleLoader__.load({
  id: 'xiaohongshu-tide',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const PANEL_ID = 'xiaohongshu-tide'

    // 外链/封面白名单：只允许 https 且 host 为 xiaohongshu.com 或其子域；图片另允许 xhscdn 图床
    const safeUrl = (raw, allowImageHost = false) => {
      try {
        const u = new URL(String(raw ?? '').trim())
        if (u.protocol !== 'https:') return ''
        const host = u.hostname.toLowerCase()
        const parts = host.split('.')
        const tld = parts[parts.length - 1] || ''
        const base = parts[parts.length - 2] || ''
        const isNote = host === 'xiaohongshu.com' || host.endsWith('.xiaohongshu.com') || (tld === 'com' && base === 'xiaohongshu')
        const isImg = tld === 'com' && base === 'xhscdn'
        if (isNote || (allowImageHost && isImg)) return u.href
      } catch {
        /* 非法 URL */
      }
      return ''
    }
    const safeNoteId = (id) => {
      const s = String(id ?? '').trim()
      return /^[A-Za-z0-9_-]{1,80}$/.test(s) ? s : ''
    }

    const TABS = [
      { key: 'history', label: '历史' },
      { key: 'memory', label: '记忆' },
      { key: 'diary', label: '日记' },
      { key: 'discover', label: '发现' },
      { key: 'notes', label: '笔记流' },
      { key: 'publish', label: '发布' },
      { key: 'settings', label: '设置' },
    ]

    const CSS = `
.xhst {
  --xhst-text: var(--dsw-alias-label-primary, var(--dsh-text-primary, #1f2328));
  --xhst-sub: var(--dsw-alias-label-secondary, var(--dsh-text-secondary, #6b7280));
  --xhst-faint: var(--dsw-alias-label-tertiary, #9aa1ab);
  --xhst-border: var(--dsw-alias-border-primary, var(--dsh-border-color, #e5e7eb));
  --xhst-card: var(--dsw-alias-bg-layer-1, var(--dsh-bg-elevated, #ffffff));
  --xhst-soft: var(--dsw-alias-bg-layer-2, var(--dsh-bg-muted, #f3f4f6));
  --xhst-accent: #ff2442;
  --xhst-ok: var(--dsw-alias-success, #15803d);
  --xhst-bad: var(--dsw-alias-danger, #b42318);
  --xhst-warn: var(--dsw-alias-warning, #b45309);
  --xhst-switch-off: rgba(148, 163, 184, 0.55);
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  box-sizing: border-box;
  padding: 18px 20px 28px;
  color: var(--xhst-text);
  font-size: 13px;
  line-height: 1.5;
}
.xhst * { box-sizing: border-box; }
.xhst-inner { max-width: 1240px; margin: 0 auto; min-width: 0; }
.xhst-hero {
  display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
  padding: 14px 16px; border: 1px solid var(--xhst-border); border-radius: 14px;
  background: var(--xhst-card);
}
.xhst-ava {
  width: 56px; height: 56px; border-radius: 14px; flex: none;
  display: flex; align-items: center; justify-content: center;
  background: linear-gradient(135deg, #ff2442, #ff785a);
  color: #fff; font-size: 24px; font-weight: 800;
  box-shadow: 0 4px 12px rgba(255, 36, 66, 0.28);
}
.xhst-name { margin: 0 0 4px; font-size: 16px; font-weight: 700; }
.xhst-lv { display: flex; align-items: center; gap: 8px; font-size: 11px; color: var(--xhst-sub); flex-wrap: wrap; }
.xhst-track { width: 110px; height: 6px; border-radius: 99px; overflow: hidden; background: var(--xhst-soft); }
.xhst-track > i { display: block; height: 100%; background: linear-gradient(90deg, #ff785a, #ff2442); }
.xhst-meta { flex: none; color: var(--xhst-faint); font-size: 11px; text-align: right; }
.xhst-risk {
  margin-top: 12px; padding: 10px 14px; border-radius: 12px;
  border: 1px solid var(--xhst-warn); background: var(--xhst-soft);
  display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
  color: var(--xhst-warn); font-size: 12px;
}
.xhst-risk.on { border-color: var(--xhst-bad); color: var(--xhst-bad); }
.xhst-quick {
  margin-top: 12px; padding: 12px 14px; border: 1px solid var(--xhst-border);
  border-radius: 14px; background: var(--xhst-card);
  display: flex; flex-direction: column; gap: 10px;
}
.xhst-quick-row { display: flex; align-items: center; gap: 8px 14px; flex-wrap: wrap; }
.xhst-seg { display: inline-flex; border: 1px solid var(--xhst-border); border-radius: 9px; overflow: hidden; }
.xhst-seg button {
  border: 0; background: transparent; color: var(--xhst-sub);
  font-size: 12px; padding: 5px 12px; cursor: pointer; font-family: inherit;
}
.xhst-seg button.on { background: var(--xhst-accent); color: #fff; font-weight: 600; }
.xhst-seg button:disabled { opacity: 0.55; cursor: not-allowed; }
.xhst-switch { display: inline-flex; align-items: center; gap: 8px; font-size: 12px; color: var(--xhst-sub); }
.xhst-switch button {
  width: 34px; height: 19px; border-radius: 99px; border: 0; cursor: pointer;
  background: var(--xhst-switch-off); position: relative; transition: background 0.15s;
  font-size: 0;
}
.xhst-switch button::after {
  content: ''; position: absolute; top: 2px; left: 2px; width: 15px; height: 15px;
  border-radius: 50%; background: #fff; transition: left 0.15s;
}
.xhst-switch button.on { background: var(--xhst-accent); }
.xhst-switch button.on::after { left: 17px; }
.xhst-switch button:disabled { opacity: 0.5; cursor: not-allowed; }
.xhst-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; margin-top: 12px; }
.xhst-card {
  border: 1px solid var(--xhst-border); border-radius: 12px; background: var(--xhst-card);
  padding: 12px 14px; min-width: 0; overflow: hidden;
}
.xhst-card h4 { margin: 0 0 6px; font-size: 13px; word-break: break-word; }
.xhst-sub2 { color: var(--xhst-sub); font-size: 11.5px; }
.xhst-faint2 { color: var(--xhst-faint); font-size: 11px; }
.xhst-bad { color: var(--xhst-bad); word-break: break-word; }
.xhst-okc { color: var(--xhst-ok); }
.xhst-warnc { color: var(--xhst-warn); }
.xhst-cover { width: 100%; height: 110px; object-fit: cover; border-radius: 8px; margin-bottom: 8px; background: var(--xhst-soft); display: block; }
.xhst-badge {
  display: inline-block; font-size: 10px; padding: 1px 7px; border-radius: 99px;
  border: 1px solid var(--xhst-border); color: var(--xhst-sub); margin-right: 4px;
}
.xhst-badge.on { background: var(--xhst-accent); border-color: var(--xhst-accent); color: #fff; }
.xhst-badge.ok { border-color: var(--xhst-ok); color: var(--xhst-ok); }
.xhst-badge.warn { border-color: var(--xhst-warn); color: var(--xhst-warn); }
.xhst-badge.bad { border-color: var(--xhst-bad); color: var(--xhst-bad); }
.xhst-tabs { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 14px; }
.xhst-tabs button {
  border: 1px solid var(--xhst-border); background: var(--xhst-card); color: var(--xhst-sub);
  padding: 6px 16px; border-radius: 10px 10px 0 0; cursor: pointer; font-size: 13px; font-family: inherit;
}
.xhst-tabs button.on { background: var(--xhst-accent); border-color: var(--xhst-accent); color: #fff; font-weight: 600; }
.xhst-body { border: 1px solid var(--xhst-border); border-radius: 0 14px 14px 14px; background: var(--xhst-card); padding: 16px; min-height: 260px; }
.xhst-stat-row { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; }
.xhst-stat { flex: 1 1 90px; border: 1px solid var(--xhst-border); border-radius: 10px; padding: 10px 12px; background: var(--xhst-soft); min-width: 0; }
.xhst-stat b { display: block; font-size: 18px; }
.xhst-stat span { font-size: 11px; color: var(--xhst-sub); }
.xhst-bars { display: flex; align-items: flex-end; gap: 6px; height: 70px; margin: 10px 0; }
.xhst-bars > div { flex: 1; background: linear-gradient(180deg, #ff785a, #ff2442); border-radius: 4px 4px 0 0; min-height: 2px; position: relative; }
.xhst-bars span { position: absolute; bottom: -18px; left: 0; right: 0; text-align: center; font-size: 9px; color: var(--xhst-faint); }
.xhst-btn {
  border: 1px solid var(--xhst-border); background: var(--xhst-card); color: var(--xhst-text);
  padding: 6px 14px; border-radius: 9px; cursor: pointer; font-size: 12.5px; font-family: inherit;
}
.xhst-btn.primary { background: var(--xhst-accent); border-color: var(--xhst-accent); color: #fff; font-weight: 600; }
.xhst-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.xhst-input, .xhst-area, .xhst-select {
  width: 100%; border: 1px solid var(--xhst-border); border-radius: 9px; padding: 7px 10px;
  font-size: 12.5px; font-family: inherit; background: var(--xhst-card); color: var(--xhst-text);
}
.xhst-area { min-height: 84px; resize: vertical; }
.xhst-field { margin-bottom: 10px; }
.xhst-field label { display: block; font-size: 11.5px; color: var(--xhst-sub); margin-bottom: 4px; }
.xhst-row2 { display: flex; gap: 10px; flex-wrap: wrap; }
.xhst-row2 > * { flex: 1 1 200px; min-width: 0; }
.xhst-empty { color: var(--xhst-faint); font-size: 12.5px; padding: 18px 0; text-align: center; }
.xhst-toast { position: fixed; right: 20px; bottom: 24px; padding: 10px 16px; border-radius: 10px; font-size: 12.5px; z-index: 50; max-width: 420px; word-break: break-word; box-shadow: 0 6px 18px rgba(0,0,0,0.18); }
.xhst-toast.ok { background: var(--xhst-ok); color: #fff; }
.xhst-toast.bad { background: var(--xhst-bad); color: #fff; }
.xhst-pre { background: var(--xhst-soft); border-radius: 8px; padding: 10px; font-size: 11px; overflow-x: auto; white-space: pre-wrap; word-break: break-word; font-family: ui-monospace, Menlo, Consolas, monospace; max-height: 320px; overflow-y: auto; }
.xhst-ring { width: 74px; height: 74px; }
.xhst-chip { display: inline-flex; align-items: center; gap: 5px; margin: 0 8px 6px 0; font-size: 11.5px; color: var(--xhst-sub); border: 1px solid var(--xhst-border); border-radius: 99px; padding: 3px 10px; }
.xhst-divider { border: 0; border-top: 1px solid var(--xhst-border); margin: 14px 0; }
`

    // ── 数据访问 ────────────────────────────────────────────
    async function getJson(path) {
      const r = await fetch(path)
      let j = null
      try {
        j = await r.json()
      } catch {
        j = null
      }
      if (!r.ok) throw new Error((j && j.error) || 'HTTP ' + r.status)
      if (j === null) throw new Error('空响应或非 JSON')
      // 正常的 {ok:true,error:'...'} 不当请求失败（error 可能只是提示字段）
      if (j.ok === false && j.error) throw new Error(String(j.error))
      return j
    }

    async function postJson(path, body) {
      const r = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body || {}),
      })
      const j = await r.json().catch(() => null)
      if (!r.ok) throw new Error((j && j.error) || 'HTTP ' + r.status)
      if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('返回不是合法 JSON')
      if (j.ok === false && j.error) throw new Error(String(j.error))
      return j
    }

    // ── 小控件 ──────────────────────────────────────────────
    function Switch({ label, on, disabled, onToggle, title }) {
      return h('span', { className: 'xhst-switch', title: title || '' },
        h('button', { type: 'button', className: on ? 'on' : '', disabled: !!disabled, onClick: onToggle }, on ? '开' : '关'),
        label,
      )
    }

    function SetNum({ label, value, min, max, hint, disabled, onSave }) {
      const [txt, setTxt] = React.useState(String(value ?? ''))
      React.useEffect(() => {
        setTxt(String(value ?? ''))
      }, [value])
      const commit = async () => {
        if (disabled) return
        const raw = txt.trim()
        if (raw === '') {
          setTxt(String(value ?? ''))
          return
        }
        let n = Math.floor(Number(raw))
        if (!Number.isFinite(n)) {
          setTxt(String(value ?? ''))
          return
        }
        if (Number.isFinite(min)) n = Math.max(min, n)
        if (Number.isFinite(max)) n = Math.min(max, n)
        try {
          await onSave(n)
        } catch {
          setTxt(String(value ?? ''))
        }
      }
      return h('label', { className: 'xhst-field' },
        h('span', { className: 'xhst-sub2' }, `${label}（${min ?? '?'}..${max ?? '?'}${hint ? '，' + hint : ''}）`),
        h('input', {
          className: 'xhst-input',
          value: txt,
          disabled: !!disabled,
          onChange: (e) => setTxt(e.target.value),
          onBlur: commit,
          onKeyDown: (e) => {
            if (e.key === 'Enter') commit()
          },
        }),
      )
    }

    function Ring({ pct, label }) {
      const r = 30
      const c = 2 * Math.PI * r
      const v = Math.max(0, Math.min(100, Number(pct) || 0))
      return h('svg', { className: 'xhst-ring', viewBox: '0 0 74 74' },
        h('circle', { cx: 37, cy: 37, r, fill: 'none', stroke: 'var(--xhst-soft)', strokeWidth: 7 }),
        h('circle', {
          cx: 37, cy: 37, r, fill: 'none',
          stroke: 'var(--xhst-accent)', strokeWidth: 7,
          strokeDasharray: `${(c * v) / 100} ${c}`,
          strokeLinecap: 'round', transform: 'rotate(-90 37 37)',
        }),
        h('text', { x: 37, y: 35, textAnchor: 'middle', fontSize: 12, fill: 'var(--xhst-text)' }, String(label ?? '')),
        h('text', { x: 37, y: 48, textAnchor: 'middle', fontSize: 8, fill: 'var(--xhst-faint)' }, 'XP 进度'),
      )
    }

    // ── 标签页 ──────────────────────────────────────────────

    function HistoryTab({ pond, onAct }) {
      const [kw, setKw] = React.useState('')
      const [day, setDay] = React.useState('')
      const items = (pond?.items ?? []).filter((it) => {
        if (kw && !(String(it.keyword ?? '').includes(kw) || String(it.title ?? '').includes(kw))) return false
        if (day && it.date !== day) return false
        return true
      })
      const stats = pond?.stats ?? {}
      const days = new Set((pond?.items ?? []).map((e) => e.date).filter(Boolean))
      const maxWeek = Math.max(1, ...(stats.week ?? []).map((w) => w.n))
      return h('div', null,
        h('div', { className: 'xhst-stat-row' },
          h('div', { className: 'xhst-stat' }, h('b', null, String(stats.items ?? 0)), h('span', null, '累计笔记')),
          h('div', { className: 'xhst-stat' }, h('b', null, String(stats.picked ?? 0)), h('span', null, '挑中')),
          h('div', { className: 'xhst-stat' }, h('b', null, String(stats.posts ?? 0)), h('span', null, '真实发布')),
          h('div', { className: 'xhst-stat' }, h('b', null, String(stats.dryPosts ?? 0)), h('span', null, '干跑记录')),
          h('div', { className: 'xhst-stat' }, h('b', null, String(days.size)), h('span', null, '活跃天数')),
        ),
        h('div', { className: 'xhst-stat-row' },
          h('div', { style: { flex: '1 1 260px', minWidth: 0 } },
            h('div', { className: 'xhst-sub2' }, '近 7 天巡检量'),
            h('div', { className: 'xhst-bars' },
              (stats.week ?? []).map((w) =>
                h('div', { key: w.date, style: { height: `${Math.max(3, (w.n / maxWeek) * 100)}%` } },
                  h('span', null, w.date.slice(5)),
                ),
              ),
            ),
          ),
          h('div', { style: { flex: 'none' } },
            Ring({ pct: stats.step ? ((stats.xpIn ?? 0) / stats.step) * 100 : 0, label: `Lv.${stats.level ?? 1}` }),
          ),
        ),
        h('div', { className: 'xhst-row2' },
          h('div', { className: 'xhst-field' },
            h('input', { className: 'xhst-input', placeholder: '按关键词/标题过滤…', value: kw, onChange: (e) => setKw(e.target.value) }),
          ),
          h('div', { className: 'xhst-field' },
            h('input', { className: 'xhst-input', placeholder: '按天过滤 YYYY-MM-DD', value: day, onChange: (e) => setDay(e.target.value) }),
          ),
        ),
        items.length === 0
          ? h('div', { className: 'xhst-empty' }, pond?.items?.length ? '没有匹配的历史记录' : '还没有巡检历史：先在「设置」开巡检或到「发现」搜一搜')
          : h('div', { className: 'xhst-cards' },
              items.map((it) =>
                h('div', { key: (it.id || '') + it.at, className: 'xhst-card' },
                  safeUrl(it.cover, true)
                    ? h('img', { className: 'xhst-cover', src: safeUrl(it.cover, true), alt: '', loading: 'lazy', referrerPolicy: 'no-referrer', onError: (e) => { e.target.style.display = 'none' } })
                    : null,
                  h('h4', null, it.title || '(无标题)'),
                  h('div', { className: 'xhst-sub2' },
                    `${it.author || '未知作者'} · 赞 ${it.likes ?? 0}${it.keyword ? ' · ' + it.keyword : ''}`),
                  h('div', { style: { marginTop: 6 } },
                    it.picked ? h('span', { className: 'xhst-badge on' }, '挑中') : h('span', { className: 'xhst-badge' }, '浏览'),
                    it.liked ? h('span', { className: 'xhst-badge ok' }, '已赞') : null,
                    it.faved ? h('span', { className: 'xhst-badge ok' }, '已藏') : null,
                    it.commented ? h('span', { className: 'xhst-badge ok' }, '已评') : null,
                  ),
                  it.valueNote ? h('div', { className: 'xhst-faint2', style: { marginTop: 6 } }, it.valueNote) : null,
                  h('div', { className: 'xhst-faint2', style: { marginTop: 6 } }, `${it.date} ${String(it.at ?? '').slice(11, 16)}`),
                  safeUrl(it.url)
                    ? h('div', { style: { marginTop: 6 } },
                        h('a', { href: safeUrl(it.url), target: '_blank', rel: 'noreferrer noopener', className: 'xhst-sub2' }, '打开原文 ↗'))
                    : null,
                ),
              ),
            ),
      )
    }

    function MemoryTab({ pond }) {
      const items = pond?.memory ?? []
      return items.length === 0
        ? h('div', { className: 'xhst-empty' }, '还没有记忆：巡检挑中笔记后会自动记到这里')
        : h('div', { className: 'xhst-cards' },
            items.map((m, i) =>
              h('div', { key: (m.at || '') + i, className: 'xhst-card' },
                h('div', { style: { marginBottom: 6 } },
                  h('span', { className: 'xhst-badge' }, m.type || 'note'),
                ),
                h('div', { style: { wordBreak: 'break-word' } }, m.text || '(空)'),
                h('div', { className: 'xhst-faint2', style: { marginTop: 6 } }, String(m.at ?? '').slice(0, 19).replace('T', ' ')),
              ),
            ),
          )
    }

    function DiaryTab({ pond, reload }) {
      const [month, setMonth] = React.useState('')
      const [archive, setArchive] = React.useState(null)
      const [err, setErr] = React.useState('')
      const load = async (m) => {
        setErr('')
        try {
          const r = await getJson('/__xhs/diary/archive?month=' + encodeURIComponent(m))
          setArchive(r)
        } catch (e) {
          setErr(String(e?.message ?? e))
        }
      }
      const diary = pond?.diary ?? {}
      return h('div', null,
        h('div', { className: 'xhst-card', style: { marginBottom: 12 } },
          h('h4', null, `今日日记（${diary.date ?? ''}）`),
          diary.exists
            ? h('div', { className: 'xhst-pre' }, diary.text || '(空)')
            : h('div', { className: 'xhst-empty' }, '今天还没有日记：跑一轮巡检就会生成'),
        ),
        h('div', { className: 'xhst-card' },
          h('h4', null, '月度归档'),
          h('div', { style: { margin: '8px 0' } },
            (diary.months ?? []).length === 0
              ? h('span', { className: 'xhst-faint2' }, '还没有归档')
              : (diary.months ?? []).map((m) =>
                  h('button', {
                    key: m, className: 'xhst-btn', style: { marginRight: 6, marginBottom: 6 },
                    onClick: () => { setMonth(m); load(m) },
                  }, m),
                ),
          ),
          month && archive
            ? h('div', { className: 'xhst-pre' }, archive.content || '(空)')
            : null,
          err ? h('div', { className: 'xhst-bad', style: { marginTop: 8 } }, err) : null,
          h('button', { className: 'xhst-btn', style: { marginTop: 8 }, onClick: reload }, '刷新'),
        ),
      )
    }

    function DiscoverTab({ pond, toast }) {
      const [q, setQ] = React.useState('')
      const [items, setItems] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [err, setErr] = React.useState('')
      const doSearch = async () => {
        if (!q.trim() || busy) return
        setBusy(true)
        setErr('')
        try {
          const r = await getJson('/__xhs/search?q=' + encodeURIComponent(q.trim()) + '&n=12')
          setItems(r.items ?? [])
        } catch (e) {
          setItems([])
          setErr(String(e?.message ?? e))
        } finally {
          setBusy(false)
        }
      }
      const interact = async (kind, id) => {
        try {
          const r = await postJson('/__xhs/' + kind, { id, dry: true })
          toast('ok', r.note || '干跑完成（未真实执行）')
        } catch (e) {
          toast('bad', String(e?.message ?? e))
        }
      }
      return h('div', null,
        h('div', { className: 'xhst-row2' },
          h('div', { className: 'xhst-field' },
            h('input', {
              className: 'xhst-input',
              placeholder: '搜索笔记关键词…（接口未实测，失败会如实报）',
              value: q,
              onChange: (e) => setQ(e.target.value),
              onKeyDown: (e) => {
                if (e.key === 'Enter') doSearch()
              },
            }),
          ),
          h('div', { className: 'xhst-field', style: { flex: '0 0 auto' } },
            h('button', { className: 'xhst-btn primary', disabled: busy, onClick: doSearch }, busy ? '搜索中…' : '搜索'),
          ),
        ),
        err ? h('div', { className: 'xhst-bad', style: { margin: '8px 0' } }, err) : null,
        items === null
          ? h('div', { className: 'xhst-empty' }, '输入关键词开始搜索；接口未实测（unverified），需要签名或登录态')
          : items.length === 0
            ? h('div', { className: 'xhst-empty' }, '没有结果')
            : h('div', { className: 'xhst-cards' },
                items.map((it) =>
                  h('div', { key: it.id, className: 'xhst-card' },
                    safeUrl(it.cover, true)
                      ? h('img', { className: 'xhst-cover', src: safeUrl(it.cover, true), alt: '', loading: 'lazy', referrerPolicy: 'no-referrer', onError: (e) => { e.target.style.display = 'none' } })
                      : null,
                    h('h4', null, it.title || '(无标题)'),
                    h('div', { className: 'xhst-sub2' }, `${it.author || '未知作者'} · 赞 ${it.likes ?? 0}`),
                    h('div', { style: { marginTop: 8 } },
                      h('button', { className: 'xhst-btn', style: { marginRight: 6 }, onClick: () => interact('like', it.id) }, '赞（干跑）'),
                      h('button', { className: 'xhst-btn', style: { marginRight: 6 }, onClick: () => interact('fav', it.id) }, '藏（干跑）'),
                      safeNoteId(it.id)
                        ? h('a', { href: 'https://www.xiaohongshu.com/explore/' + encodeURIComponent(safeNoteId(it.id)), target: '_blank', rel: 'noreferrer noopener', className: 'xhst-sub2' }, '打开 ↗')
                        : null,
                    ),
                  ),
                ),
              ),
      )
    }

    function NotesTab({ toast }) {
      const [items, setItems] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [err, setErr] = React.useState('')
      const [detail, setDetail] = React.useState(null)
      const load = async () => {
        setBusy(true)
        setErr('')
        try {
          const r = await getJson('/__xhs/feed')
          setItems(r.items ?? [])
        } catch (e) {
          setItems([])
          setErr(String(e?.message ?? e))
        } finally {
          setBusy(false)
        }
      }
      const openNote = async (id) => {
        try {
          const r = await getJson('/__xhs/note?id=' + encodeURIComponent(id))
          setDetail(r.note ?? null)
          toast('ok', '已拉取笔记详情（unverified）')
        } catch (e) {
          setDetail(null)
          toast('bad', String(e?.message ?? e))
        }
      }
      return h('div', null,
        h('div', { style: { marginBottom: 10 } },
          h('button', { className: 'xhst-btn primary', disabled: busy, onClick: load }, busy ? '读取中…' : '刷新发现流'),
          h('span', { className: 'xhst-faint2', style: { marginLeft: 10 } }, '发现流需要登录态与签名，未实测（unverified）'),
        ),
        err ? h('div', { className: 'xhst-bad', style: { margin: '8px 0' } }, err) : null,
        detail
          ? h('div', { className: 'xhst-card', style: { marginBottom: 12 } },
              h('h4', null, detail.title || '(无标题)'),
              h('div', { className: 'xhst-sub2' }, `${detail.author || ''} · 赞 ${detail.likes ?? 0} · 藏 ${detail.collects ?? 0} · 评 ${detail.comments ?? 0}`),
              h('div', { className: 'xhst-pre', style: { marginTop: 8, maxHeight: 200 } }, detail.desc || '(无正文)'),
              h('button', { className: 'xhst-btn', style: { marginTop: 8 }, onClick: () => setDetail(null) }, '收起'),
            )
          : null,
        items === null
          ? h('div', { className: 'xhst-empty' }, '点「刷新发现流」拉取推荐笔记；失败时先到「设置 → 账号」登录')
          : items.length === 0
            ? h('div', { className: 'xhst-empty' }, '发现流为空')
            : h('div', { className: 'xhst-cards' },
                items.map((it) =>
                  h('div', { key: it.id, className: 'xhst-card' },
                    safeUrl(it.cover, true)
                      ? h('img', { className: 'xhst-cover', src: safeUrl(it.cover, true), alt: '', loading: 'lazy', referrerPolicy: 'no-referrer', onError: (e) => { e.target.style.display = 'none' } })
                      : null,
                    h('h4', null, it.title || '(无标题)'),
                    h('div', { className: 'xhst-sub2' }, `${it.author || ''} · 赞 ${it.likes ?? 0}`),
                    h('button', { className: 'xhst-btn', style: { marginTop: 8 }, onClick: () => openNote(it.id) }, '看详情'),
                  ),
                ),
              ),
      )
    }

    function PublishTab({ pond, reload, toast }) {
      const [title, setTitle] = React.useState('')
      const [body, setBody] = React.useState('')
      const [images, setImages] = React.useState('')
      const [dry, setDry] = React.useState(true)
      const [confirm, setConfirm] = React.useState(false)
      const [busy, setBusy] = React.useState(false)
      const posts = pond?.posts ?? []
      const cfg = pond?.config ?? {}
      React.useEffect(() => {
        if (cfg.dryRunDefault === false && !confirm) setDry(false)
        // 只在设置明确关闭干跑默认时同步一次；确认勾选始终由使用者手动勾
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [cfg.dryRunDefault])
      const submit = async () => {
        if (busy) return
        const imgs = images.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
        setBusy(true)
        try {
          const r = await postJson('/__xhs/publish', { title, body, images: imgs, dry, confirm })
          toast('ok', r.note || (r.dry ? '干跑完成' : '已提交（审核中，提交成功已真机校准；公开可见仍 verified:false，请人工核对）'))
          reload()
        } catch (e) {
          toast('bad', String(e?.message ?? e))
        } finally {
          setBusy(false)
        }
      }
      return h('div', null,
        h('div', { className: 'xhst-field' },
          h('label', null, `标题（≤20 字，超长会报错不静默截断；当前 ${title.length}/20）`),
          h('input', { className: 'xhst-input', value: title, maxLength: 60, onChange: (e) => setTitle(e.target.value), placeholder: '笔记标题' }),
        ),
        h('div', { className: 'xhst-field' },
          h('label', null, `正文（必填，≤1000 字；当前 ${body.length}/1000）`),
          h('textarea', { className: 'xhst-area', value: body, onChange: (e) => setBody(e.target.value), placeholder: '笔记正文…' }),
        ),
        h('div', { className: 'xhst-field' },
          h('label', null, '本地图片绝对路径（每行一张，1–18 张；平台仅支持 jpg/jpeg/png/webp）'),
          h('textarea', { className: 'xhst-area', value: images, onChange: (e) => setImages(e.target.value), placeholder: 'dataDir\\pictures\\a.jpg\ndataDir\\pictures\\b.png' }),
        ),
        h('div', { className: 'xhst-quick-row', style: { marginBottom: 10 } },
          Switch({
            label: '干跑（默认开：只校验，不联网不打开页面）',
            on: dry,
            onToggle: () => setDry(!dry),
          }),
          Switch({
            label: '我确认要真实发布（dry=false 时必勾）',
            on: confirm,
            disabled: dry,
            onToggle: () => setConfirm(!confirm),
          }),
          h('button', { className: 'xhst-btn primary', disabled: busy, onClick: submit }, busy ? '处理中…' : '发布'),
        ),
        h('div', { className: 'xhst-faint2', style: { marginBottom: 12 } },
          `真实发布三重闸：dry:false + 勾选确认 + 面板「写闸门」打开（当前 allowWrites=${cfg.allowWrites === true ? '开' : '关'}），再过风控冷却/单飞锁/每日额度（postPerDay=${cfg.postPerDay ?? 3}）。真实流程：fresh 页 → 点「上传图文」tab → 上传 1–18 张图（平台仅支持 jpg/jpeg/png/webp，插件限 ≤20MB）→ 填标题（≤20 字）与必填正文 → 滚动进视口后真鼠标点 xhs-publish-btn 右侧红色「发布」区（0.62/0.66 坐标，不是 host 中心）→ 等成功判据；登录拦截/风控验证/入口缺失/按钮禁用/坐标越界/超时都会报错并带诊断。2026-12-20 真机已走通到提交成功（submitted:true、calibrated:true、unverified:false、stage:submitted-review）；成功页只是审核中，公开可见仍保守 verified:false，请到笔记管理页人工核对。视频笔记未接入。`),
        h('h4', null, '发布记录'),
        posts.length === 0
          ? h('div', { className: 'xhst-empty' }, '还没有发布记录')
          : h('div', { className: 'xhst-cards' },
              posts.map((p) =>
                h('div', { key: p.id || p.at, className: 'xhst-card' },
                  h('div', { style: { marginBottom: 6 } },
                    p.dry ? h('span', { className: 'xhst-badge' }, '干跑') : p.ok ? h('span', { className: 'xhst-badge warn' }, '已提交·审核中') : h('span', { className: 'xhst-badge bad' }, '失败'),
                    p.verified ? h('span', { className: 'xhst-badge ok' }, '已验证') : null,
                  ),
                  h('div', { style: { wordBreak: 'break-word' } }, p.title || '(无标题)'),
                  h('div', { className: 'xhst-faint2', style: { marginTop: 4 } }, `${p.date} · 图 ${p.images ?? 0} 张 · 正文 ${p.bodyLength ?? 0} 字`),
                  p.note ? h('div', { className: 'xhst-faint2', style: { marginTop: 4 } }, p.note) : null,
                  p.error ? h('div', { className: 'xhst-bad', style: { marginTop: 4 } }, p.error) : null,
                ),
              ),
            ),
      )
    }

    function SettingsTab({ pond, reload, toast }) {
      const cfg = pond?.config ?? {}
      const account = pond?.account ?? {}
      const channel = pond?.channel ?? {}
      const risk = pond?.risk ?? {}
      const wake = pond?.wake ?? {}
      const modelStatus = pond?.modelStatus ?? {}
      const ledger = pond?.ledger ?? []
      const [sessions, setSessions] = React.useState(null)
      const [apiKey, setApiKey] = React.useState('')
      const [loginBusy, setLoginBusy] = React.useState(false)
      const [loginOut, setLoginOut] = React.useState('')
      const [loginQr, setLoginQr] = React.useState(null)
      const [loginHint, setLoginHint] = React.useState('')
      const loginTimerRef = React.useRef(null)
      const loginPollCountRef = React.useRef(0)
      const loginPollingRef = React.useRef(false)
      const loginFailRef = React.useRef(0)
      const loginAliveRef = React.useRef(true)
      React.useEffect(() => {
        getJson('/__xhs/wake')
          .then((r) => setSessions(r.sessions ?? null))
          .catch(() => setSessions(null))
      }, [])
      const stopLoginTimer = React.useCallback(() => {
        if (loginTimerRef.current) {
          clearInterval(loginTimerRef.current)
          loginTimerRef.current = null
        }
      }, [])
      React.useEffect(() => {
        loginAliveRef.current = true
        return () => {
          loginAliveRef.current = false
          stopLoginTimer()
        }
      }, [stopLoginTimer])
      const patch = async (p, msg) => {
        try {
          await postJson('/__xhs/settings', p)
          toast('ok', msg || '已保存')
          reload()
        } catch (e) {
          toast('bad', String(e?.message ?? e))
        }
      }
      const openLogin = async () => {
        setLoginBusy(true)
        setLoginOut('')
        try {
          const r = await postJson('/__xhs/login/open', {})
          const msg = (r && r.note) ? String(r.note) : '已打开登录页（专用 Edge 窗口，端口 ' + String((r && r.port) || '') + '）。可回面板点「扫码登录」扫面板里的码，或在这个窗口里自行登录。'
          setLoginOut(msg)
          toast(r && r.ok === false ? 'bad' : 'ok', r && r.ok === false ? String(r.error || '打开失败') : msg)
        } catch (e) {
          setLoginOut('打开失败：' + String(e?.message ?? e))
          toast('bad', String(e?.message ?? e))
        } finally {
          if (loginAliveRef.current) setLoginBusy(false)
        }
      }
      const startQrLogin = async () => {
        if (loginBusy) return
        stopLoginTimer()
        loginPollCountRef.current = 0
        loginFailRef.current = 0
        setLoginBusy(true)
        setLoginQr(null)
        setLoginHint('')
        setLoginOut('正在打开专用 Edge 登录页并生成二维码…')
        try {
          const j = await postJson('/__xhs/login/start', {})
          if (!loginAliveRef.current) return
          if (!j || j.ok === false || !j.qr) throw new Error((j && j.error) ? String(j.error) : '返回缺少二维码')
          setLoginQr({ qr: j.qr, qrHash: j.qrHash || '' })
          if (j.hint) setLoginHint(String(j.hint))
          setLoginOut('等待扫码…（打开手机小红书或微信 → 扫一扫；二维码会自动刷新，请直接扫面板里的码）')
          loginTimerRef.current = setInterval(async () => {
            if (!loginAliveRef.current || loginPollingRef.current) return
            loginPollCountRef.current += 1
            if (loginPollCountRef.current > 90) {
              stopLoginTimer()
              setLoginQr(null)
              setLoginOut('二维码等待超时（约 3 分钟），请重新点「扫码登录」')
              return
            }
            loginPollingRef.current = true
            try {
              const p = await postJson('/__xhs/login/poll', {}, 12000)
              if (!loginAliveRef.current) return
              const st = String((p && p.state) || '')
              if (st === 'ok' || (p && p.login)) {
                loginFailRef.current = 0
                stopLoginTimer()
                setLoginQr(null)
                setLoginHint('')
                setLoginOut('扫码登录成功（已检测到登录 cookie，接口未确认）')
                if (toast) toast('ok', '扫码登录成功')
                try { if (reload) await reload() } catch { /* 刷新失败不影响成功提示 */ }
              } else if (st === 'waiting') {
                loginFailRef.current = 0
                setLoginHint((p && p.hint) ? String(p.hint) : '')
                setLoginOut('等待扫码…（打开手机小红书或微信 → 扫一扫；二维码会自动刷新，请直接扫面板里的码）')
                // 每 20 次轮询（约 40 秒）重新取一张二维码；小红书二维码有效期较短，poll 本身不再截图
                if (loginPollCountRef.current % 20 === 0) {
                  try {
                    const q = await postJson('/__xhs/login/start', {})
                    if (loginAliveRef.current && q && q.ok !== false && q.qr) {
                      setLoginQr((prev) => (prev && prev.qrHash === (q.qrHash || '') ? prev : { qr: q.qr, qrHash: q.qrHash || '' }))
                      if (q.hint) setLoginHint(String(q.hint))
                    }
                  } catch { /* 刷新失败保留旧二维码，下一轮继续 */ }
                }
              } else if (st === 'need_open') {
                loginFailRef.current = 0
                stopLoginTimer()
                setLoginQr(null)
                setLoginHint('')
                setLoginOut('请重新出码：' + String((p && p.error) || '登录页或二维码不在了'))
              } else {
                setLoginOut((p && p.error) ? String(p.error) : '等待扫码…')
              }
            } catch (e) {
              if (!loginAliveRef.current) return
              loginFailRef.current += 1
              if (loginFailRef.current >= 3) {
                stopLoginTimer()
                setLoginOut('轮询连续失败，已停止：' + String(e?.message ?? e) + '（可重新点「扫码登录」）')
              } else {
                setLoginOut('网络抖动，继续等待…（' + loginFailRef.current + '/3）')
              }
            } finally {
              loginPollingRef.current = false
            }
          }, 2000)
        } catch (e) {
          if (!loginAliveRef.current) return
          setLoginOut('出码失败：' + String(e?.message ?? e))
          if (toast) toast('bad', '扫码登录失败：' + String(e?.message ?? e))
        } finally {
          if (loginAliveRef.current) setLoginBusy(false)
        }
      }
      const checkLogin = async () => {
        setLoginBusy(true)
        setLoginOut('')
        try {
          const r = await getJson('/__xhs/login/check')
          setLoginOut(r.login ? '已登录（cookie 探针 web_session 存在）' : ('未登录：' + String(r.reason || '')))
          if (r.login) {
            stopLoginTimer()
            setLoginQr(null)
            setLoginHint('')
          }
          toast(r.login ? 'ok' : 'bad', r.login ? '已登录' : r.reason || '未登录')
          if (reload) reload()
        } catch (e) {
          setLoginOut('检查失败：' + String(e?.message ?? e))
          toast('bad', String(e?.message ?? e))
        } finally {
          if (loginAliveRef.current) setLoginBusy(false)
        }
      }
      const runPatrol = async () => {
        try {
          const r = await postJson('/__xhs/patrol', {})
          toast('ok', r.message || '巡检完成')
          reload()
        } catch (e) {
          toast('bad', String(e?.message ?? e))
        }
      }
      const testModel = async () => {
        try {
          const r = await postJson('/__xhs/model/test', {})
          if (r.ok) toast('ok', `模型 OK：${r.provider}/${r.model}（${r.ms}ms）`)
          else toast('bad', r.error || '测试失败')
        } catch (e) {
          toast('bad', String(e?.message ?? e))
        }
      }
      const wakeTest = async () => {
        try {
          await postJson('/__xhs/wake/test', {})
          toast('ok', '测试唤醒已发送')
        } catch (e) {
          toast('bad', String(e?.message ?? e))
        }
      }
      const clearRisk = async () => {
        try {
          await postJson('/__xhs/risk/clear', {})
          toast('ok', '已解除冷却')
          reload()
        } catch (e) {
          toast('bad', String(e?.message ?? e))
        }
      }
      const isAuto = cfg.modelProvider !== 'qwen' && cfg.modelProvider !== 'zhipu' && cfg.modelProvider !== 'custom'
      return h('div', null,
        // 账号
        h('div', { className: 'xhst-card', style: { marginBottom: 12 } },
          h('h4', null, '账号（专用 Edge profile + 端口 ' + (channel.port ?? '9343') + '）'),
          h('div', { className: 'xhst-sub2', style: { margin: '6px 0' } },
            account.unknown
              ? channel.up
                ? '通道已启动，登录态未知：' + (account.reason || '')
                : account.reason || '通道未启动（首屏不拉起浏览器）'
              : account.login
                ? '已登录（cookie 探针 web_session 存在）'
                : '未登录：' + (account.reason || '')),
          loginOut ? h('div', { className: 'xhst-sub2', style: { margin: '6px 0' } }, loginOut) : null,
          loginQr
            ? h('div', { style: { marginTop: 8 } }, [
                h('img', {
                  key: 'qimg',
                  src: loginQr.qr,
                  alt: '小红书扫码登录二维码',
                  width: 220,
                  height: 220,
                  style: { display: 'block', width: 220, height: 220, imageRendering: 'pixelated', borderRadius: 8, border: '1px solid #d9d9d9', background: '#fff' },
                }),
                h('div', { key: 'qhint', className: 'xhst-faint2', style: { marginTop: 6 } },
                  '手机小红书或微信 → 扫一扫；二维码会自动刷新，请直接扫面板里的码。'),
                loginHint ? h('div', { key: 'qpagehint', className: 'xhst-faint2', style: { marginTop: 4 } }, '页面提示：' + loginHint) : null,
              ])
            : null,
          h('div', { className: 'xhst-quick-row' },
            h('button', { className: 'xhst-btn primary', disabled: loginBusy, onClick: startQrLogin }, loginBusy ? '出码中…' : (account.login ? '重新扫码' : '扫码登录')),
            h('button', { className: 'xhst-btn', disabled: loginBusy, onClick: openLogin }, '打开登录页'),
            h('button', { className: 'xhst-btn', disabled: loginBusy, onClick: checkLogin }, '刷新登录状态'),
            h('span', { className: 'xhst-faint2' }, '优先扫面板里的码；扫码/短信由你手动完成；登录态只存在专用 profile，不导入不保存明文 cookie'),
          ),
        ),
        // 写闸门
        h('div', { className: 'xhst-card', style: { marginBottom: 12 } },
          h('h4', null, '写闸门'),
          h('div', { className: 'xhst-quick-row', style: { marginBottom: 8 } },
            Switch({
              label: '写总闸 allowWrites（关 = 全部真实写拒绝）',
              on: cfg.allowWrites === true,
              onToggle: () => patch({ allowWrites: !(cfg.allowWrites === true) }, '写总闸已更新'),
              title: '真实写还需 dry:false + confirm:true',
            }),
            Switch({
              label: '发布默认干跑 dryRunDefault',
              on: cfg.dryRunDefault !== false,
              onToggle: () => patch({ dryRunDefault: cfg.dryRunDefault === false }, '已更新'),
            }),
          ),
          h('div', { className: 'xhst-row2' },
            h(SetNum, { label: '每日发布额度 postPerDay（0=不限）', value: cfg.postPerDay, min: 0, max: 50, onSave: (v) => patch({ postPerDay: v }, '已保存') }),
            h(SetNum, { label: '风控冷却分钟 riskCooldownMinutes', value: cfg.riskCooldownMinutes, min: 1, max: 1440, onSave: (v) => patch({ riskCooldownMinutes: v }, '已保存') }),
            h(SetNum, { label: 'CDP 调试端口 cdpPort', value: cfg.cdpPort, min: 1024, max: 65535, onSave: (v) => patch({ cdpPort: v }, '已保存（重启插件后生效于新通道）') }),
          ),
        ),
        // 互动
        h('div', { className: 'xhst-card', style: { marginBottom: 12 } },
          h('h4', null, '互动（默认全关；CDP 页面操作未实测）'),
          h('div', { className: 'xhst-quick-row', style: { marginBottom: 8 } },
            Switch({ label: '自动点赞 likeOn', on: cfg.likeOn === true, onToggle: () => patch({ likeOn: !(cfg.likeOn === true) }, '已更新') }),
            Switch({ label: '自动收藏 favOn', on: cfg.favOn === true, onToggle: () => patch({ favOn: !(cfg.favOn === true) }, '已更新') }),
            Switch({ label: '评论开关 commentOn', on: cfg.commentOn === true, onToggle: () => patch({ commentOn: !(cfg.commentOn === true) }, '已更新') }),
          ),
          h('div', { className: 'xhst-row2' },
            h(SetNum, { label: '每日点赞额度 likePerDay', value: cfg.likePerDay, min: 0, max: 200, onSave: (v) => patch({ likePerDay: v }, '已保存') }),
            h(SetNum, { label: '每日收藏额度 favPerDay', value: cfg.favPerDay, min: 0, max: 200, onSave: (v) => patch({ favPerDay: v }, '已保存') }),
            h(SetNum, { label: '每日评论额度 commentPerDay', value: cfg.commentPerDay, min: 0, max: 200, onSave: (v) => patch({ commentPerDay: v }, '已保存') }),
          ),
        ),
        // 巡检
        h('div', { className: 'xhst-card', style: { marginBottom: 12 } },
          h('h4', null, '巡检'),
          h('div', { className: 'xhst-quick-row', style: { marginBottom: 8 } },
            Switch({ label: '自动巡检 autoRun', on: cfg.autoRun === true, onToggle: () => patch({ autoRun: !(cfg.autoRun === true) }, '已更新') }),
            Switch({ label: '模型智能总闸 modelOn', on: cfg.modelOn === true, onToggle: () => patch({ modelOn: !(cfg.modelOn === true) }, '已更新') }),
            h('button', { className: 'xhst-btn', onClick: runPatrol }, '手动跑一轮'),
          ),
          h('div', { className: 'xhst-field' },
            h('label', null, '巡检关键词（逗号分隔；空 = 用发现流）'),
            h('input', {
              className: 'xhst-input',
              defaultValue: (cfg.keywords ?? []).join(', '),
              onBlur: (e) => patch({ keywords: e.target.value }, '关键词已保存'),
            }),
          ),
          h('div', { className: 'xhst-row2' },
            h(SetNum, { label: '巡检间隔（分钟）', value: cfg.autoEveryMinutes, min: 5, max: 1440, onSave: (v) => patch({ autoEveryMinutes: v }, '已保存') }),
            h(SetNum, { label: '每天最多几轮（0=不限）', value: cfg.runsPerDay, min: 0, max: 48, onSave: (v) => patch({ runsPerDay: v }, '已保存') }),
            h(SetNum, { label: '每轮挑几条', value: cfg.pickPerRound, min: 1, max: 10, onSave: (v) => patch({ pickPerRound: v }, '已保存') }),
          ),
          h('div', { className: 'xhst-quick-row' },
            Switch({ label: '智能挑选 smartPick', on: cfg.smartPick === true, onToggle: () => patch({ smartPick: !(cfg.smartPick === true) }, '已更新') }),
            Switch({ label: 'AI 日记 smartDiary', on: cfg.smartDiary === true, onToggle: () => patch({ smartDiary: !(cfg.smartDiary === true) }, '已更新') }),
            Switch({ label: '价值判断 valueNote', on: cfg.valueNote === true, onToggle: () => patch({ valueNote: !(cfg.valueNote === true) }, '已更新') }),
          ),
        ),
        // 模型线路
        h('div', { className: 'xhst-card', style: { marginBottom: 12 } },
          h('h4', null, '模型线路'),
          h('div', { className: 'xhst-sub2', style: { margin: '6px 0' } },
            `当前：${modelStatus.found ? `${modelStatus.provider}/${modelStatus.model}（${modelStatus.source}）` : '未找到可用线路'}${modelStatus.routeError ? '；' + modelStatus.routeError : ''}`),
          h('div', { className: 'xhst-field' },
            h('select', {
              className: 'xhst-select',
              value: cfg.modelProvider ?? 'auto',
              onChange: (e) => patch({ modelProvider: e.target.value }, '线路已切换'),
            },
              h('option', { value: 'auto' }, '跟随宿主默认（自动发现）'),
              h('option', { value: 'qwen' }, 'Qwen（阿里云百炼）'),
              h('option', { value: 'zhipu' }, '智谱（GLM）'),
              h('option', { value: 'custom' }, '自定义'),
            ),
          ),
          isAuto
            ? h('div', { className: 'xhst-faint2', style: { marginBottom: 8 } },
                'auto 线路使用 DSH profile 与 ~/.dsh/.env 的密钥；本地手填密钥在 auto 下不可用（防未绑定密钥被误用）。')
            : h('div', { className: 'xhst-field' },
                h('label', null, 'API Key（只写保存，不回显；必须绑定到当前线路）'),
                h('div', { className: 'xhst-quick-row' },
                  h('input', { className: 'xhst-input', type: 'password', value: apiKey, onChange: (e) => setApiKey(e.target.value), placeholder: 'sk-…（留空不动）', style: { flex: 1 } }),
                  h('button', {
                    className: 'xhst-btn',
                    disabled: !apiKey.trim(),
                    onClick: async () => {
                      await patch({ modelApiKey: apiKey.trim() }, '密钥已保存（不回显）')
                      setApiKey('')
                    },
                  }, '保存密钥'),
                  h('button', { className: 'xhst-btn', onClick: () => patch({ clearModelKey: true }, '本地密钥已清除') }, '清除密钥'),
                ),
              ),
          h('div', { className: 'xhst-row2' },
            h(SetNum, { label: '模型超时（秒）', value: cfg.modelTimeoutSec, min: 5, max: 120, onSave: (v) => patch({ modelTimeoutSec: v }, '已保存') }),
          ),
          h('div', { className: 'xhst-field' },
            h('label', null, '口味 / 关注方向（智能挑选与价值判断用）'),
            h('input', { className: 'xhst-input', defaultValue: cfg.modelTaste ?? '', onBlur: (e) => patch({ modelTaste: e.target.value }, '口味已保存'), placeholder: '留空 = 内置默认' }),
          ),
          h('div', { className: 'xhst-quick-row' },
            h('button', { className: 'xhst-btn', onClick: testModel }, '测试模型'),
          ),
        ),
        // 唤醒
        h('div', { className: 'xhst-card', style: { marginBottom: 12 } },
          h('h4', null, '负责会话唤醒'),
          h('div', { className: 'xhst-sub2', style: { margin: '6px 0' } },
            `待处理 ${wake.pending ?? 0} 条 · 上次 ${wake.lastWakeAt || '无'} ${wake.lastError ? ' · 错误：' + wake.lastError : ''}`),
          h('div', { className: 'xhst-quick-row', style: { marginBottom: 8 } },
            Switch({
              label: '唤醒 wakeOn',
              on: wake.on === true,
              onToggle: () => patch({ wakeOn: !(wake.on === true) }, wake.on ? '已关闭唤醒' : '已开启唤醒（需先绑定负责会话）'),
            }),
            Switch({ label: '只暂停投递 wakePaused', on: wake.paused === true, onToggle: () => patch({ wakePaused: !(wake.paused === true) }, '已更新') }),
            h('button', { className: 'xhst-btn', onClick: wakeTest }, '发测试唤醒'),
          ),
          h('div', { className: 'xhst-field' },
            h('label', null, '负责会话'),
            h('select', {
              className: 'xhst-select',
              value: cfg.wakeSessionId ?? '',
              onChange: (e) => patch({ wakeSessionId: e.target.value }, '负责会话已绑定'),
            },
              h('option', { value: '' }, sessions === null ? '（读不到会话列表）' : '（未绑定）'),
              (sessions ?? []).map((s) =>
                h('option', { key: s.sessionId, value: s.sessionId }, (s.title || s.sessionId) + (s.running ? '（运行中）' : '')),
              ),
            ),
          ),
          h('div', { className: 'xhst-faint2' },
            '唤醒类型只有发布结果（publish）与巡检新发现（patrol）：评论/通知源在小红书不可达，未接入。'),
        ),
        // 总闸与静默
        h('div', { className: 'xhst-card', style: { marginBottom: 12 } },
          h('h4', null, '总闸与静默时段'),
          h('div', { className: 'xhst-quick-row', style: { marginBottom: 8 } },
            Switch({ label: '总闸 autoPaused（暂停自动巡检与唤醒投递，不拦手动写）', on: cfg.autoPaused === true, onToggle: () => patch({ autoPaused: !(cfg.autoPaused === true) }, '已更新') }),
          ),
          h('div', { className: 'xhst-field' },
            h('label', null, '静默时段 HH:MM-HH:MM（支持跨午夜；留空不限）'),
            h('input', { className: 'xhst-input', defaultValue: cfg.quietHours ?? '', placeholder: '如 23:00-07:00', onBlur: (e) => patch({ quietHours: e.target.value }, '已保存') }),
          ),
          risk.cooling
            ? h('div', { className: 'xhst-quick-row' },
                h('span', { className: 'xhst-warnc' }, `风控冷却中（至 ${risk.until}）：${risk.reason || ''}`),
                h('button', { className: 'xhst-btn', onClick: clearRisk }, '解除冷却'),
              )
            : h('div', { className: 'xhst-faint2' }, '当前无风控冷却'),
        ),
        // 运行日志 / 台账 / 数据
        h('div', { className: 'xhst-card', style: { marginBottom: 12 } },
          h('h4', null, '接口台账（全部如实标注）'),
          h('div', { className: 'xhst-pre' },
            ledger.map((l) => `${l.status.toUpperCase().padEnd(12)} ${l.name} — ${l.api} [${l.access}]`).join('\n') || '(空)'),
          h('h4', { style: { marginTop: 12 } }, '运行日志（最近 20 条）'),
          h('div', { className: 'xhst-pre' },
            (pond?.runlog ?? []).map((r) => `${String(r.ts ?? '').slice(0, 19).replace('T', ' ')} ${r.type} ${r.summary || r.error || ''}`).join('\n') || '(空)'),
          h('h4', { style: { marginTop: 12 } }, '数据位置'),
          h('div', { className: 'xhst-faint2' },
            'settings.json / history.json / memory.jsonl / out+digest（日记）/ posts.json / run-log.jsonl / risk-state.json / wake.json / model-secret.json / edge-profile/ 都在插件数据目录（$DSH_HOME/xiaohongshu-tide 或 ~/.dsh/xiaohongshu-tide），不在 npm 包里。'),
          h('div', { className: 'xhst-faint2', style: { marginTop: 6 } },
            `版本 ${pond?.version ?? '?'} · 未接入：视频笔记（${pond?.notImplemented?.videoNote ?? 'not-implemented'}）`),
        ),
      )
    }

    // ── 主面板 ──────────────────────────────────────────────
    function Panel() {
      const [tab, setTab] = React.useState('history')
      const [pond, setPond] = React.useState(null)
      const [loading, setLoading] = React.useState(true)
      const [loadErr, setLoadErr] = React.useState('')
      const [toastMsg, setToastMsg] = React.useState(null)

      const toast = React.useCallback((kind, text) => {
        setToastMsg({ kind, text })
        setTimeout(() => setToastMsg(null), 5000)
      }, [])

      const loadPond = React.useCallback(async (quiet) => {
        if (!quiet) setLoading(true)
        try {
          const r = await getJson('/__xhs/state')
          setPond(r)
          setLoadErr('')
        } catch (e) {
          setLoadErr(String(e?.message ?? e))
        } finally {
          setLoading(false)
        }
      }, [])

      React.useEffect(() => {
        loadPond(false)
        const t = setInterval(() => loadPond(true), 60000)
        return () => clearInterval(t)
      }, [loadPond])

      const cfg = pond?.config ?? {}
      const stats = pond?.stats ?? {}

      const hero = h('div', { className: 'xhst-hero' },
        h('div', { className: 'xhst-ava' }, '书'),
        h('div', { style: { flex: '1 1 200px', minWidth: 0 } },
          h('p', { className: 'xhst-name' }, '小红书潮'),
          h('div', { className: 'xhst-lv' },
            h('span', null, `Lv.${stats.level ?? 1}`),
            h('span', { className: 'xhst-track' }, h('i', { style: { width: `${stats.step ? Math.min(100, ((stats.xpIn ?? 0) / stats.step) * 100) : 0}%` } })),
            h('span', null, `${stats.xpIn ?? 0}/${stats.step ?? 200} XP`),
            h('span', null, `累计 ${stats.items ?? 0} 条`),
          ),
        ),
        h('div', { className: 'xhst-meta' },
          h('div', null, pond?.account?.login ? '已登录' : pond?.account?.unknown ? '登录态未知' : '未登录'),
          h('div', null, pond?.channel?.up ? '通道在线' : '通道未启动'),
          h('div', null, `v${pond?.version ?? '?'}`),
        ),
      )

      const riskBanner = pond?.risk?.cooling
        ? h('div', { className: 'xhst-risk on' },
            `风控冷却中（至 ${pond.risk.until}）：${pond.risk.reason || ''} · 冷却期只拦写操作，读操作不受影响`,
            h('button', {
              className: 'xhst-btn',
              onClick: async () => {
                try {
                  await postJson('/__xhs/risk/clear', {})
                  toast('ok', '已解除冷却')
                  loadPond(true)
                } catch (e) {
                  toast('bad', String(e?.message ?? e))
                }
              },
            }, '解除冷却'),
          )
        : null

      const quick = h('div', { className: 'xhst-quick' },
        h('div', { className: 'xhst-quick-row' },
          h('span', { className: 'xhst-qk xhst-sub2' }, '快捷开关'),
          Switch({
            label: '总闸',
            on: cfg.autoPaused === true,
            onToggle: async () => {
              try {
                await postJson('/__xhs/settings', { autoPaused: !(cfg.autoPaused === true) })
                toast('ok', cfg.autoPaused ? '总闸已解除' : '总闸已开启：巡检/唤醒暂停')
                loadPond(true)
              } catch (e) {
                toast('bad', String(e?.message ?? e))
              }
            },
            title: '暂停所有自动动作',
          }),
          Switch({
            label: '发布默认干跑',
            on: cfg.dryRunDefault !== false,
            onToggle: async () => {
              try {
                await postJson('/__xhs/settings', { dryRunDefault: cfg.dryRunDefault === false })
                loadPond(true)
              } catch (e) {
                toast('bad', String(e?.message ?? e))
              }
            },
          }),
          Switch({
            label: '写总闸',
            on: cfg.allowWrites === true,
            onToggle: async () => {
              try {
                await postJson('/__xhs/settings', { allowWrites: !(cfg.allowWrites === true) })
                toast('ok', cfg.allowWrites ? '写总闸已关闭' : '写总闸已打开（真实写仍需 dry:false + confirm）')
                loadPond(true)
              } catch (e) {
                toast('bad', String(e?.message ?? e))
              }
            },
          }),
          Switch({
            label: '自动巡检',
            on: cfg.autoRun === true,
            onToggle: async () => {
              try {
                await postJson('/__xhs/settings', { autoRun: !(cfg.autoRun === true) })
                loadPond(true)
              } catch (e) {
                toast('bad', String(e?.message ?? e))
              }
            },
          }),
          Switch({
            label: '唤醒',
            on: cfg.wakeOn === true,
            onToggle: async () => {
              try {
                await postJson('/__xhs/settings', { wakeOn: !(cfg.wakeOn === true) })
                loadPond(true)
              } catch (e) {
                toast('bad', String(e?.message ?? e))
              }
            },
          }),
          h('button', { className: 'xhst-btn', onClick: () => loadPond(true) }, '刷新'),
        ),
      )

      const tabBar = h('div', { className: 'xhst-tabs' },
        TABS.map((t) =>
          h('button', { key: t.key, className: tab === t.key ? 'on' : '', onClick: () => setTab(t.key) }, t.label),
        ),
      )

      let content = null
      if (tab === 'history') content = h(HistoryTab, { pond })
      else if (tab === 'memory') content = h(MemoryTab, { pond })
      else if (tab === 'diary') content = h(DiaryTab, { pond, reload: () => loadPond(true) })
      else if (tab === 'discover') content = h(DiscoverTab, { pond, toast })
      else if (tab === 'notes') content = h(NotesTab, { toast })
      else if (tab === 'publish') content = h(PublishTab, { pond, reload: () => loadPond(true), toast })
      else content = h(SettingsTab, { pond, reload: () => loadPond(true), toast })

      return h('div', { className: 'xhst' },
        h('div', { className: 'xhst-inner' },
          hero,
          riskBanner,
          quick,
          toastMsg ? h('div', { className: 'xhst-toast ' + toastMsg.kind, role: 'status' }, toastMsg.text) : null,
          !pond && loading
            ? h('div', { className: 'xhst-card', style: { marginTop: 12 } }, h('div', { className: 'xhst-empty' }, '读取中…'))
            : null,
          !pond && !loading && loadErr
            ? h('div', { className: 'xhst-card', style: { marginTop: 12 } },
                h('div', { className: 'xhst-bad' }, loadErr),
                h('button', { className: 'xhst-btn', style: { marginTop: 8 }, onClick: () => loadPond(false) }, '重试'),
              )
            : null,
          pond ? tabBar : null,
          pond ? h('div', { className: 'xhst-body' }, content) : null,
        ),
      )
    }

    /** 默认图标：头像图片（内联 base64，侧栏与面板共用） */
    const XHS_ICON = 'data:image/jpeg;base64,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'
    function TideIcon(props) {
      const size = (props && props.size) || 20
      return h('img', {
        src: XHS_ICON,
        width: size,
        height: size,
        alt: '',
        draggable: false,
        'aria-hidden': true,
        style: { display: 'block', width: size, height: size, borderRadius: '50%', objectFit: 'cover' },
      })
    }
    return {
      inject: ['slots'],
      apply(ctx) {
        const style = document.createElement('style')
        style.setAttribute('data-plugin-css', 'xiaohongshu-tide')
        style.textContent = CSS
        document.head.appendChild(style)
        ctx.effect(() => () => style.remove(), 'xiaohongshu-tide: 面板样式')

        const slots = (typeof ctx.get === 'function' ? ctx.get('slots') : undefined) || ctx.slots
        if (!slots) {
          console.warn('[xiaohongshu-tide] 拿不到 slots 服务，面板未注册')
          return
        }
        slots.inject('sidebar.panellist', () =>
          slots.register(
            { name: 'sidebar.panellist', id: PANEL_ID, order: 87, label: '小红书潮' },
            () => h(TideIcon),
          ),
        )
        slots.inject('main', () =>
          slots.register({ name: 'main', key: PANEL_ID }, () => h(Panel)),
        )
      },
    }
  },
})
