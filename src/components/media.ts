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

  return alive(DB_DATA.file_attachment)
    .filter((row) => /^image\//i.test(row.content_type ?? '') || /^video\//i.test(row.content_type ?? ''))
    .sort((a, b) => b.gmt_create.localeCompare(a.gmt_create))
    .slice(0, limit)
    .map((row) => ({
      url: assetUrl(row.stored_path),
      kind: /^video\//i.test(row.content_type ?? '') ? 'video' as const : 'image' as const,
      alt: `${businessLabels[row.business_type] ?? '媒体'}附件 · ${row.file_name}`,
      businessType: row.business_type,
      businessId: row.business_id,
    }))
}
