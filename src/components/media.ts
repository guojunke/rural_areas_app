/** 首页轮播媒体：从附件表派生最新的 image/video 资源 */
import { DB_DATA, alive } from '../constant/rural_areas-data'
import { assetUrl } from '../constant/business'

export type MediaItem = {
  url: string
  kind: 'image' | 'video'
  alt: string
  businessType: string
  businessId: number | null
}

/** 按上传时间倒序取前 N 条可播放/可预览的媒体附件 */
export function latestMedia(limit = 3): MediaItem[] {
  const businessLabels: Record<string, string> = {
    project_type_icon: '工程量',
    tender_data: '标段资料',
    video: '现场影音',
    notice: '通知单',
    daily_paper: '日报',
  }

  /** hash 文件名对用户无意义，截取前 6 位作为标识 */
  function shortName(fileName: string): string {
    const base = fileName.replace(/\.[^.]+$/, '')
    return /^[0-9a-f]{16,}$/i.test(base) ? `${base.slice(0, 6)}…` : fileName
  }

  return alive(DB_DATA.file_attachment)
    .filter((row) => /^image\//i.test(row.content_type ?? '') || /^video\//i.test(row.content_type ?? ''))
    .sort((a, b) => b.gmt_create.localeCompare(a.gmt_create))
    .slice(0, limit)
    .map((row) => {
      // 优先关联业务对象名称，让图片有明确归属
      const ownerName = row.business_type === 'project_type_icon'
        ? alive(DB_DATA.project_type).find((item) => item.id === row.business_id)?.name
        : row.business_type === 'tender_data'
          ? alive(DB_DATA.tender_data).find((item) => item.id === row.business_id)?.title
          : row.business_type === 'video'
            ? alive(DB_DATA.video).find((item) => item.id === row.business_id)?.title
            : undefined
      const label = businessLabels[row.business_type] ?? '媒体'
      return {
        url: assetUrl(row.stored_path),
        kind: /^video\//i.test(row.content_type ?? '') ? 'video' as const : 'image' as const,
        alt: ownerName ? `${label} · ${ownerName}` : `${label} · ${shortName(row.file_name)}`,
        businessType: row.business_type,
        businessId: row.business_id,
      }
    })
}
