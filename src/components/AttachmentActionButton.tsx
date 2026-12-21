import { useState } from 'react'
import {
  downloadAttachment,
  openAttachment,
  type AttachmentOutcome,
  type AttachmentRef,
} from '../services/attachment'
import { hasNativeBridge } from '../services/nativeBridge'
import './AttachmentAction.css'

type NoticeTone = 'success' | 'info' | 'error'

/** action=open 交系统应用打开（仅壳内有意义）；action=download 下载落盘 */
type AttachmentAction = 'open' | 'download'

type AttachmentActionButtonProps = {
  /** 归一化后的附件引用（url / fileName / isPdf / isImage / mime / token） */
  attachment: AttachmentRef
  /** icon=纯图标方形按钮（列表行）；button=带文案按钮（详情操作区） */
  variant?: 'icon' | 'button'
  /** 按钮文案（button 形态生效，icon 形态作为 aria-label） */
  label?: string
  /** 动作：open=其他应用打开，download=下载文件（默认） */
  action?: AttachmentAction
  disabled?: boolean
  /** 下载 / 打开结果提示回调，由外层页面决定 Toast 样式与归属 */
  onNotice?: (text: string, tone: NoticeTone) => void
  className?: string
}

function outcomeNotice(
  outcome: AttachmentOutcome,
  fileName: string,
  action: AttachmentAction,
  isNative: boolean,
): { text: string; tone: NoticeTone } {
  switch (outcome) {
    case 'opened':
      // 壳内只是把任务交原生处理，是否真能打开由原生 Toast 反馈；前端不先报「已打开」，避免与失败提示打架
      return isNative
        ? { text: action === 'open' ? '正在用其他应用打开…' : '正在下载…', tone: 'info' }
        : { text: `已用应用打开：${fileName}`, tone: 'info' }
    case 'saved':
      return isNative
        ? { text: '正在下载…', tone: 'info' }
        : { text: `已开始下载：${fileName}`, tone: 'success' }
    case 'opened-web':
      return { text: `已在新窗口打开：${fileName}`, tone: 'info' }
    case 'failed':
      return { text: `下载失败：${fileName}`, tone: 'error' }
  }
}

/** 下载图标 */
function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M12 3.5v11" />
      <path d="m7.5 10 4.5 4.5 4.5-4.5" />
      <path d="M4.5 17.5v3h15v-3" />
    </svg>
  )
}

/** 用其他应用打开图标 */
function OpenAppIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M14 4h6v6" />
      <path d="M20 4 11 13" />
      <path d="M20 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h5" />
    </svg>
  )
}

/**
 * 统一附件操作按钮：图片 / PDF 由对应查看器在线预览，
 * 其余格式壳内由原生下载后用系统应用打开（无应用回落落盘），浏览器环境 Blob 落盘 / 新窗口。
 * 知识库列表、知识库详情、工程详情资料行统一复用本组件，避免各处重复下载逻辑。
 */
export default function AttachmentActionButton({
  attachment,
  variant = 'icon',
  label,
  action = 'download',
  disabled,
  onNotice,
  className,
}: AttachmentActionButtonProps) {
  const [busy, setBusy] = useState(false)
  const fileName = attachment.fileName || '附件'
  const text = label ?? (variant === 'button' ? '下载文件' : '下载')

  async function handleClick(): Promise<void> {
    if (busy || disabled) return
    setBusy(true)
    const isNative = hasNativeBridge()
    onNotice?.(`正在处理：${fileName}`, 'info')
    try {
      const outcome = action === 'open'
        ? await openAttachment(attachment)
        : await downloadAttachment(attachment)
      const notice = outcomeNotice(outcome, fileName, action, isNative)
      onNotice?.(notice.text, notice.tone)
    } catch {
      onNotice?.(`下载失败：${fileName}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  const classes = [
    'attachment-action',
    `attachment-action--${variant}`,
    action === 'open' ? 'attachment-action--open' : '',
    busy ? 'is-busy' : '',
    className ?? '',
  ].filter(Boolean).join(' ')

  return (
    <button
      type="button"
      className={classes}
      disabled={disabled || busy}
      aria-busy={busy}
      aria-label={busy ? `正在下载：${fileName}` : text}
      title={text}
      onClick={() => void handleClick()}
    >
      {busy ? (
        <span className="attachment-action__spinner" aria-hidden="true" />
      ) : action === 'open' ? (
        <OpenAppIcon />
      ) : (
        <DownloadIcon />
      )}
      {variant === 'button' && <span className="attachment-action__text">{busy ? '正在下载…' : text}</span>}
    </button>
  )
}
