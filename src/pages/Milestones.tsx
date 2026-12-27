import { useCallback, useEffect, useState, type SyntheticEvent } from 'react'
import EmptyState from '../components/EmptyState'
import MediaLightbox from '../components/MediaLightbox'
import PageHeader from '../components/PageHeader'
import type { MediaItem } from '../components/media'
import { useAuth } from '../context/auth-context'
import { isOwnerUser } from '../services/fundPayment'
import {
  listAllMilestones,
  milestoneImageUrl,
  type MilestoneItem,
} from '../services/milestones'
import './ListPage.css'
import './Milestones.css'

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : '里程碑加载失败，请稍后重试'
}

/** 统一展示到分钟，与后端 yyyy-MM-dd HH:mm:ss 对齐 */
function formatDateTime(value: string): string {
  if (!value) return ''
  return value.replace('T', ' ').slice(0, 16)
}

/** 里程碑：仅业主可见；按创建日期倒序展示图片卡片，点击图片全屏查看（复用 MediaLightbox） */
export default function Milestones() {
  const { user } = useAuth()
  const owner = isOwnerUser(user)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [rows, setRows] = useState<MilestoneItem[]>([])
  const [preview, setPreview] = useState<MediaItem | null>(null)

  const load = useCallback(async () => {
    if (!owner) return
    setLoading(true)
    setError('')
    try {
      const list = await listAllMilestones()
      setRows(list)
    } catch (caught) {
      setRows([])
      setError(messageOf(caught))
    } finally {
      setLoading(false)
    }
  }, [owner])

  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  function handleImageError(event: SyntheticEvent<HTMLImageElement>) {
    // 不替换成本地兜底图，只标注该图片加载失败
    event.currentTarget.closest('.milestone-card__media')?.classList.add('is-failed')
  }

  function openPreview(item: MilestoneItem, url: string) {
    setPreview({
      url,
      kind: 'image',
      alt: item.title,
      businessType: 'milestone_image',
      businessId: item.id,
      // /file/download?fileName= 地址推断不出真实文件名，显式传入供下载使用
      fileName: item.imageName ?? undefined,
    })
  }

  return (
    <main className="shell list-page milestones-page">
      <PageHeader
        title="里程碑"
        eyebrow="工程进度"
        crumbs={[{ label: '里程碑' }]}
      />

      {!owner ? (
        <EmptyState
          title="无权查看"
          description="里程碑仅业主账号可查看"
          icon="milestone"
        />
      ) : loading ? (
        <p className="milestones-page__status" role="status">加载中…</p>
      ) : error ? (
        <div className="milestones-page__error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => { void load() }}>重新加载</button>
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="暂无里程碑"
          description="后台尚未发布里程碑记录"
          icon="milestone"
        />
      ) : (
        <>
          <div className="milestones-page__meta">
            <span>共 <strong className="tabular">{rows.length}</strong> 个里程碑</span>
            <span>按创建日期倒序 · 点击图片全屏查看</span>
          </div>
          <ul className="milestones-grid">
            {rows.map((item) => {
              const imageUrl = milestoneImageUrl(item)
              return (
                <li className="milestone-card" key={item.id}>
                  <button
                    type="button"
                    className="milestone-card__btn"
                    disabled={!imageUrl}
                    aria-label={imageUrl ? `全屏查看里程碑图片：${item.title}` : `${item.title}（暂无图片）`}
                    onClick={() => { if (imageUrl) openPreview(item, imageUrl) }}
                  >
                    <span className="milestone-card__media">
                      {imageUrl ? (
                        <>
                          <img src={imageUrl} alt="" loading="lazy" onError={handleImageError} />
                          <span className="milestone-card__zoom" aria-hidden="true">点击查看</span>
                        </>
                      ) : (
                        <span className="milestone-card__placeholder">暂无图片</span>
                      )}
                    </span>
                    <span className="milestone-card__body">
                      <strong className="milestone-card__title">{item.title}</strong>
                      {item.gmtCreate && (
                        <time className="milestone-card__time" dateTime={item.gmtCreate.replace(' ', 'T')}>
                          {formatDateTime(item.gmtCreate)}
                        </time>
                      )}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}

      {preview && <MediaLightbox item={preview} onClose={() => setPreview(null)} />}
    </main>
  )
}
