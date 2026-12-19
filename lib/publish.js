// lib/publish.js
/**
 * 图文笔记发布（L3）：
 *   · 校验：标题 ≤20 字（超长报错，绝不静默截断）、正文 ≤1000 字、图 1–18 张
 *   · 三重闸门：dry 默认 true；真实写需 dry:false + confirm:true + allowWrites:true
 *     再过风控冷却（不联网）、单飞锁（调用方）、每日额度
 *   · 流程（CDP，参考本机已真发过的适配器记录）：
 *       fresh 标签页打开发布页 → 点「上传图文」→ 挂图（≤18 张）→ 等编辑器（60s）
 *       → 关引导弹窗 → 填标题 → 正文注入 → dry 到此为止 → 真发按 rect 点发布键
 *   · 成功判定保守：/publish/success 只是「审核中」，一律 verified:false
 * ============================================================================
 */
import {
  gotoPublishFresh,
  fillInput,
  insertRichText,
  realClick,
  clickText,
  attachFiles,
} from './cdp.js'

import { sleep } from './http.js'
import { lstat, realpath, open } from 'node:fs/promises'
import { resolve, relative, isAbsolute, sep } from 'node:path'

export const TITLE_MAX = 20
export const BODY_MAX = 1000
export const IMAGES_MIN = 1
export const IMAGES_MAX = 18
export const IMAGE_MAX_BYTES = 20 * 1024 * 1024
export const VIDEO_NOTE_STATUS = 'not-implemented'

const IMAGE_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.avif']
const VIDEO_EXT = ['.mp4', '.mov', '.m4v', '.avi', '.webm']

function imageMagicKind(buf) {
  if (!buf || buf.length < 2) return ''
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg'
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png'
  }
  const head6 = buf.length >= 6 ? buf.toString('ascii', 0, 6) : ''
  if (head6 === 'GIF87a' || head6 === 'GIF89a') return 'gif'
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp'
  }
  if (buf[0] === 0x42 && buf[1] === 0x4d) return 'bmp'
  if (buf.length >= 12 && buf.toString('ascii', 4, 8) === 'ftyp') {
    const brand = buf.toString('ascii', 8, 12)
    if (['avif', 'avis', 'heif', 'heic', 'mif1', 'msf1'].includes(brand)) return 'avif'
  }
  return ''
}

function isWithin(root, target) {
  const win = process.platform === 'win32'
  const a = win ? root.toLowerCase() : root
  const b = win ? target.toLowerCase() : target
  const rel = relative(a, b)
  return rel === '' || (!rel.startsWith('..' + sep) && rel !== '..' && !isAbsolute(rel))
}

/**
 * 异步校验发布图片（在打开页面/上传前调用，工具与面板共用）：
 *   · lstat 必须是普通文件（拒绝符号链接/目录）
 *   · realpath 后必须位于 dataDir 或 settings.imageRoots 内
 *   · 魔数校验（JPEG/PNG/GIF/WEBP/BMP/AVIF 等）
 *   · 单张 ≤ IMAGE_MAX_BYTES（20MB）
 * 通过时返回 realpath 列表；错误不携带完整路径。
 */
export async function validateImageFiles(
  images = [],
  { dataDir = '', imageRoots = [], maxBytes = IMAGE_MAX_BYTES } = {},
) {
  const list = Array.isArray(images) ? images : [images]
  const rawRoots = []
  if (dataDir) rawRoots.push(dataDir)
  if (Array.isArray(imageRoots)) rawRoots.push(...imageRoots)
  const roots = []
  for (const raw of rawRoots) {
    const s = String(raw ?? '').trim()
    if (!s) continue
    try {
      const rp = await realpath(resolve(s))
      if (!roots.includes(rp)) roots.push(rp)
    } catch {
      /* 不存在的根目录忽略 */
    }
  }
  if (!roots.length) throw new Error('未配置允许的图片目录（dataDir / imageRoots），拒绝发布')
  const limit = Math.max(1, Number(maxBytes) || IMAGE_MAX_BYTES)
  const out = []
  for (let i = 0; i < list.length; i++) {
    const raw = String(list[i] ?? '').trim()
    const n = i + 1
    if (!raw || raw.includes('\0')) throw new Error(`第 ${n} 张图片路径无效`)
    const abs = resolve(raw)
    let st
    try {
      st = await lstat(abs)
    } catch {
      throw new Error(`第 ${n} 张图片不存在或无法访问`)
    }
    if (st.isSymbolicLink()) throw new Error(`第 ${n} 张图片是符号链接，已拒绝`)
    if (!st.isFile()) throw new Error(`第 ${n} 张图片不是普通文件，已拒绝`)
    let rp
    try {
      rp = await realpath(abs)
    } catch {
      throw new Error(`第 ${n} 张图片无法解析真实路径`)
    }
    if (!roots.some((root) => isWithin(root, rp))) {
      throw new Error(`第 ${n} 张图片不在允许的图片目录内（dataDir / imageRoots）`)
    }
    if (st.size > limit) {
      throw new Error(`第 ${n} 张图片超过大小上限（${Math.round(limit / 1024 / 1024)}MB）`)
    }
    if (st.size === 0) throw new Error(`第 ${n} 张图片为空文件`)
    let head
    let fh = null
    try {
      fh = await open(rp, 'r')
      const buf = Buffer.alloc(32)
      const { bytesRead } = await fh.read(buf, 0, 32, 0)
      head = buf.subarray(0, bytesRead)
    } catch {
      throw new Error(`第 ${n} 张图片读取失败`)
    } finally {
      if (fh) await fh.close().catch(() => {})
    }
    if (!imageMagicKind(head)) throw new Error(`第 ${n} 张图片不是受支持的图片文件（魔数校验失败）`)
    out.push(rp)
  }
  return out
}

export function isImageFile(f) {
  const ext = String(f).toLowerCase().match(/\.[a-z0-9]+$/)?.[0] || ''
  return IMAGE_EXT.includes(ext)
}
export function isVideoFile(f) {
  const ext = String(f).toLowerCase().match(/\.[a-z0-9]+$/)?.[0] || ''
  return VIDEO_EXT.includes(ext)
}

/**
 * 发布内容纯文本校验（不碰文件系统）。超限抛错（含具体超了多少），绝不静默截断。
 * 注意：这里只按扩展名粗筛图片；真正发布前必须再经 validateImageFiles()
 * 做 lstat/realpath 目录白名单/魔数/大小校验（工具与 /__xhs/publish 两条路径共用）。
 * @returns {{title:string, body:string, images:string[]}}
 */
export function validateNotePost({ title = '', body = '', images = [] } = {}) {
  const t = String(title ?? '').trim()
  const b = String(body ?? '').trim()
  const imgs = (Array.isArray(images) ? images : [images]).map((f) => String(f ?? '').trim()).filter(Boolean)

  if (!t && !b) throw new Error('标题和正文不能都为空')
  if (t.length > TITLE_MAX) {
    throw new Error(`标题超长：${t.length} 字，上限 ${TITLE_MAX} 字（超 ${t.length - TITLE_MAX}）。已拒绝发布，不做静默截断`)
  }
  if (b.length > BODY_MAX) {
    throw new Error(`正文超长：${b.length} 字，上限 ${BODY_MAX} 字（超 ${b.length - BODY_MAX}）。已拒绝发布，不做静默截断`)
  }
  if (imgs.length < IMAGES_MIN) throw new Error('图文笔记至少需要 1 张图片')
  if (imgs.length > IMAGES_MAX) {
    throw new Error(`图片过多：${imgs.length} 张，上限 ${IMAGES_MAX} 张`)
  }
  const bad = imgs.filter((f) => !isImageFile(f))
  if (bad.length) throw new Error('存在不是图片的文件：' + bad.join(', '))
  const dup = imgs.filter((f, i) => imgs.indexOf(f) !== i)
  if (dup.length) throw new Error('存在重复图片：' + [...new Set(dup)].join(', '))
  return { title: t, body: b, images: imgs }
}

/** 今日已发布条数（从 posts.json 数今天的真实发布） */
export function countTodayPosts(posts = [], { now = new Date() } = {}) {
  const p = (n) => String(n).padStart(2, '0')
  const today = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
  return (Array.isArray(posts) ? posts : []).filter(
    (r) => r && r.dry !== true && String(r.date ?? '').startsWith(today),
  ).length
}

/**
 * 写闸门（纯函数，可单测）。返回 { ok:true, dry } 或 { ok:false, why, message }。
 * 真实写要同时满足：dry===false、confirm===true、allowWrites===true、
 * 不在风控冷却中、每日额度未超、不在静默时段（由调用方传）。
 */
export function checkWriteGate({
  dry,
  confirm,
  allowWrites,
  settings = {},
  riskState = null,
  postsToday = 0,
  kind = 'post',
  dailyCap = 0,
  now = Date.now(),
} = {}) {
  const wantDry = dry === undefined || dry === null ? settings.dryRunDefault !== false : Boolean(dry)
  if (wantDry) return { ok: true, dry: true }
  if (confirm !== true) {
    return { ok: false, why: 'confirm', message: '真实写需要 confirm:true（防误发；面板上对应「我确认」勾选）' }
  }
  if (allowWrites !== true) {
    return {
      ok: false,
      why: 'allowWrites',
      message: '写总闸未打开（settings.allowWrites=false）。请先在面板「设置 → 写闸门」明确打开，再执行真实写',
    }
  }
  // 冷却判断：调用方传入 riskState（读取 dataDir/risk-state.json 的结果）
  const untilMs = riskState ? Date.parse(String(riskState.until ?? '')) : NaN
  const cooling = Number.isFinite(untilMs) && untilMs > now
  if (cooling) {
    return {
      ok: false,
      why: 'risk',
      message: `风控冷却中（至 ${riskState?.until ?? '?'}），拒绝写操作且不联网`,
    }
  }
  const cap = Number(dailyCap ?? settings.postPerDay ?? 0) || 0
  if (cap > 0 && Number(postsToday) >= cap) {
    return {
      ok: false,
      why: 'quota',
      message: `已达今日额度：${kind} 每天上限 ${cap} 条，今天已 ${Number(postsToday)} 条`,
    }
  }
  return { ok: true, dry: false }
}

/**
 * 图文笔记发布主流程。
 * @param {object} o
 *   cdp          Cdp 实例
 *   post         { title, body, images }
 *   dry          干跑（默认 true）
 *   shotsDir     截图目录（可选）
 *   log          async (entry) => void  运行日志
 */
export async function publishImageNote({ cdp, post, dry = true, log = async () => {}, shotsDir = '' } = {}) {
  const valid = validateNotePost(post)
  if (dry) {
    return {
      ok: true,
      dry: true,
      verified: false,
      title: valid.title,
      bodyLength: valid.body.length,
      images: valid.images.length,
      note: '干跑完成：仅本地校验，未打开页面、未上传图片、未点发布、未真实发布',
    }
  }
  const page = await gotoPublishFresh(cdp)
  await sleep(7000)
  await log({ at: new Date().toISOString(), type: 'publish', stage: 'page-open', dry, url: 'creator publish page' })

  // 切到「上传图文」标签
  await clickText(cdp, page, '上传图文', { maxWidth: 200 }).catch(() => {})
  await sleep(2500)

  // 挂图（≤18 张）
  await attachFiles(
    cdp,
    page,
    `(() => {
      const b = [...document.querySelectorAll('button, div, span')].filter(e => (e.innerText||'').trim() === '上传图片' && e.getBoundingClientRect().width > 20).pop();
      if (b) (b.closest('button') || b).click();
      return b ? 'ok' : 'none';
    })()`,
    valid.images,
  )

  // 等编辑器出现（上传可能很慢，60 秒上限；实测记录约 60s）
  const editorUp = await cdp.waitFor(
    page,
    `!!document.querySelector('input[placeholder*="填写标题"]')`,
    60000,
    1000,
  )
  if (!editorUp) throw new Error('图片上传后编辑器没出现（60 秒内）。可能未登录、页面改版或上传失败')
  await log({ at: new Date().toISOString(), type: 'publish', stage: 'editor-up', dry })

  // 关新手引导弹窗
  await cdp
    .eval(page, `(() => { [...document.querySelectorAll('.feature-guide__btn, .guide-btn')].forEach(e => e.click()); return 'ok'; })()`)
    .catch(() => {})
  await sleep(600)

  if (valid.title) await fillInput(cdp, page, 'input[placeholder*="填写标题"]', valid.title)
  await insertRichText(cdp, page, '.tiptap.ProseMirror', valid.body)

  // 真发：发布键是自定义元素 XHS-PUBLISH-BTN，必须按 rect 真鼠标点
  await realClick(cdp, page, 'xhs-publish-btn')
  const ok = await cdp.waitFor(
    page,
    `location.href.includes('/publish/success') || location.href.includes('published=true')`,
    25000,
    1000,
  )
  if (!ok) {
    throw new Error('点了发布但没有出现发布成功页（可能风控拦截、必填项缺失或页面改版）。请人工核对发布页当前状态')
  }
  // 保守判定：成功页只是「审核中」，不代表公开可见；verified 一律 false
  return {
    ok: true,
    dry: false,
    verified: false,
    stage: 'submitted-review',
    title: valid.title,
    images: valid.images.length,
    url: 'https://creator.xiaohongshu.com/new/note-manager',
    note: '笔记已提交，处于审核中。这是保守判定：公开可见与否需去笔记管理页或账号主页人工核对',
  }
}
