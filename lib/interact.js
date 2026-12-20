// lib/interact.js
/**
 * 互动层（L2）：点赞 / 收藏 / 评论。
 * 全部走 CDP 页面操作，全部未实测（unverified）：
 *   · 在笔记页（www.xiaohongshu.com/explore/<id>）找互动按钮后真鼠标点
 *   · 选择器与按钮位置未校准，找不到时如实报错，绝不假装成功
 *   · 开关（likeOn/favOn/commentOn）默认关；真实写同发布走三重闸门 + 冷却 + 额度
 * ============================================================================
 */
import { gotoPublishFresh } from './cdp.js'
import { sleep } from './http.js'
import { cachedXsecToken, normNoteId } from './read.js'

export const NOTE_PAGE_URL = 'https://www.xiaohongshu.com/explore/'

/** 候选选择器：按优先级试，全部找不到就报「未找到（选择器未验证）」 */
const SELECTORS = {
  like: [
    '.like-wrapper',
    'button[class*="like"]',
    '.interact-container .like',
    'div[class*="basic"] .like',
    '[class*="like-btn"]',
  ],
  fav: [
    '.collect-wrapper',
    'button[class*="collect"]',
    '.interact-container .collect',
    '[class*="collect-btn"]',
  ],
  // 2026-12-20 真机：评论输入是 <p id="content-textarea" contenteditable="true" class="content-input">
  commentInput: [
    '#content-textarea',
    '.engage-bar p.content-input',
    '.engage-bar .content-input[contenteditable="true"]',
    '.engage-bar [contenteditable="true"]',
  ],
  // 2026-12-20 真机：评论发送是 engage-bar 里的 <button class="btn submit">发送</button>；
  // .bottom-box-right-submit-button 是页面顶部搜索框的提交图标，不能点（之前点了它，评论没发出去）
  commentSubmit: [
    '.engage-bar button.btn.submit',
    '.engage-bar .btn.submit',
    '.engage-bar button[class*="submit"]',
    '.engage-bar .submit-btn',
  ],
}

/** 部分笔记直接按 /explore/<id> 打开会 404；用搜索/发现缓存里的 xsec_token 拼出可读链接 */
function noteUrl(id) {
  const nid = normNoteId(id)
  const token = cachedXsecToken(nid)
  return NOTE_PAGE_URL + encodeURIComponent(nid) + (token ? `?xsec_token=${encodeURIComponent(token)}&xsec_source=pc_feed` : '')
}

async function clickFirstMatch(cdp, page, selectors, label) {
  for (const sel of selectors) {
    try {
      const rect = await cdp.eval(page, `(() => {
        const el = document.querySelector(${JSON.stringify(sel)});
        if (!el) return 'none';
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return 'invisible';
        return JSON.stringify([Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]);
      })()`)
      if (typeof rect === 'string' && rect.startsWith('[')) {
        const [x, y] = JSON.parse(rect)
        await cdp.connect(page)
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' })
        await sleep(100)
        await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 })
        await sleep(80)
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 })
        await sleep(500)
        return sel
      }
    } catch {
      /* 换下一个候选 */
    }
  }
  throw new Error(`${label}失败：页面上没找到互动按钮（选择器未验证且页面可能改版），未做任何写操作`)
}

/** 打开笔记页（fresh，避免 SPA 僵页） */
async function openNotePage(cdp, id) {
  return gotoPublishFresh(cdp, noteUrl(id))
}

/**
 * 点赞 / 取消点赞（action=like|unlike）。未验证：只保证找不到按钮时如实报错。
 */
export async function likeNote({ cdp, id, action = 'like' } = {}) {
  const nid = String(id ?? '').trim()
  if (!nid) throw new Error('缺笔记 id')
  const page = await openNotePage(cdp, nid)
  await sleep(4000)
  // 未登录时页面会跳登录；先探测
  const href = String((await cdp.eval(page, 'location.href')) ?? '')
  if (href.includes('/login') || href.includes('signin')) {
    throw new Error('未登录：浏览器被重定向到登录页，请先在面板「设置 → 账号」完成登录')
  }
  const sel = await clickFirstMatch(cdp, page, SELECTORS.like, action === 'unlike' ? '取消点赞' : '点赞')
  return { ok: true, unverified: true, id: nid, action, selector: sel, note: 'CDP 页面点击已执行；是否生效未验证，请在页面上人工确认' }
}

/**
 * 收藏 / 取消收藏（action=fav|unfav）。未验证，语义同点赞。
 */
export async function favNote({ cdp, id, action = 'fav' } = {}) {
  const nid = String(id ?? '').trim()
  if (!nid) throw new Error('缺笔记 id')
  const page = await openNotePage(cdp, nid)
  await sleep(4000)
  const href = String((await cdp.eval(page, 'location.href')) ?? '')
  if (href.includes('/login') || href.includes('signin')) {
    throw new Error('未登录：浏览器被重定向到登录页，请先在面板「设置 → 账号」完成登录')
  }
  const sel = await clickFirstMatch(cdp, page, SELECTORS.fav, action === 'unfav' ? '取消收藏' : '收藏')
  return { ok: true, unverified: true, id: nid, action, selector: sel, note: 'CDP 页面点击已执行；是否生效未验证，请在页面上人工确认' }
}

/**
 * 评论笔记。未验证；正文 ≤500 字（保守上限），评论框找不到就如实报错。
 */
export async function commentNote({ cdp, id, text } = {}) {
  const nid = normNoteId(id)
  const t = String(text ?? '').trim()
  if (!nid) throw new Error('缺笔记 id')
  if (!t) throw new Error('评论内容为空')
  if (t.length > 500) throw new Error(`评论超长：${t.length} 字，本插件保守上限 500 字`)
  const page = await openNotePage(cdp, nid)
  await sleep(4000)
  const href = String((await cdp.eval(page, 'location.href')) ?? '')
  if (href.includes('/login') || href.includes('signin')) {
    throw new Error('未登录：浏览器被重定向到登录页，请先在面板「设置 → 账号」完成登录')
  }
  // 404/缺 token 时页面是「页面不见了」，先明确报出来，不再甩锅给选择器
  let pageOk = false
  try {
    pageOk = (await cdp.eval(page, `(() => { const t = String(document.title || ''); const body = String(document.body ? document.body.innerText : ''); return !/页面不见了|404/i.test(t) && !/当前笔记暂时无法浏览/.test(body) && !!(document.querySelector('#detail-title') || document.querySelector('.note-content') || document.querySelector('#content-textarea')); })()`)) === true
  } catch { /* 下面按未打开处理 */ }
  if (!pageOk) throw new Error('笔记页没打开：可能缺少 xsec_token（缓存里没有）、笔记已删或受限；请先用 xhs_search / xhs_feed 找到该笔记再互动')
  // 聚焦评论框并注入文本（先真鼠标点一下，再 focus；contenteditable 在部分版本只认真点击）
  let focused = false
  for (const sel of SELECTORS.commentInput) {
    try {
      const r = await cdp.eval(page, `(() => {
        const el = document.querySelector(${JSON.stringify(sel)});
        if (!el) return 'no-el';
        const b = el.getBoundingClientRect();
        if (!b.width || !b.height) return 'invisible';
        try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
        const rc = el.getBoundingClientRect();
        el.click();
        el.focus();
        return JSON.stringify({ x: Math.round(rc.left + rc.width / 2), y: Math.round(rc.top + rc.height / 2) });
      })()`)
      if (typeof r === 'string' && r.startsWith('{')) {
        const pt = JSON.parse(r)
        await cdp.connect(page)
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y, button: 'none' })
        await sleep(80)
        await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 })
        await sleep(60)
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 })
        await sleep(250)
        focused = true
        break
      }
    } catch {
      /* 换下一个 */
    }
  }
  if (!focused) throw new Error('评论失败：没找到可聚焦的评论输入框（页面可能改版），未做任何写操作')
  await cdp.connect(page)
  await cdp.send('Input.insertText', { text: t })
  await sleep(900)
  // 点发送
  const sel = await clickFirstMatch(cdp, page, SELECTORS.commentSubmit, '发送评论')
  await sleep(2400)
  // 平台可能弹滑块/拼图安全验证：识别到可见验证层就明确返回「被验证拦下」，不绕
  let blocked = ''
  try {
    blocked = String((await cdp.eval(page, `(() => { const body = String(document.body ? document.body.innerText : ''); const els = [...document.querySelectorAll('[class*="captcha"],[class*="slide-verify"],[class*="slider-verify"],[class*="verify-slider"],[class*="security-verify"]')]; const vis = els.some(e => { const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false; const cls = String(e.className || ''); return /captcha/i.test(cls) || /安全验证|拖动箭头|请完成验证|拼图/.test(body); }); return vis ? 'captcha' : ''; })()`)) ?? '')
  } catch { /* ignore */ }
  if (blocked) {
    return {
      ok: false,
      sent: true,
      verified: false,
      unverified: true,
      blocked: 'captcha',
      id: nid,
      text: t.slice(0, 120),
      selector: sel,
      note: '平台弹出安全验证（滑块/拼图/verify 组件），评论未确认发出；已停手不绕，请稍后人工处理后再试',
    }
  }
  // 核对只取评论项，显式剔除输入框/编辑器里的文字（避免文字还留在输入框却误报成功）；按字符切避免拆 emoji 代理对
  const probe = Array.from(t).slice(0, 16).join('').replace(/\s+/g, ' ').trim()
  let seen = false
  try {
    seen = (await cdp.eval(page, `(() => { const els = [...document.querySelectorAll('.comment-item, .parent-comment, .comment-inner-container')]; const parts = els.map(e => { const c = e.cloneNode(true); c.querySelectorAll('#content-textarea, .content-input, [contenteditable="true"]').forEach(x => x.remove()); return String(c.innerText || ''); }); const all = parts.join('\\n').replace(/\\s+/g, ' '); return all.includes(${JSON.stringify(probe)}); })()`)) === true
  } catch { /* ignore */ }
  return {
    ok: seen,
    sent: true,
    verified: seen,
    unverified: !seen,
    id: nid,
    text: t.slice(0, 120),
    selector: sel,
    note: seen ? 'CDP 评论已提交，评论区已出现原文' : 'CDP 已点发送，但当前评论区没看到原文（可能审核延迟/加载慢/页面改版）；请用 xhs_comments 或笔记页人工核对，不要盲目重复发',
  }
}
