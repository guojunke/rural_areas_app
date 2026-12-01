/** 全局搜索：跨所有业务元素检索，按类型分组返回。 */
import {
  DB_DATA, alive,
} from '../constant/rural_areas-data'
import { ENGINEERING_TYPE_LABELS, engineeringTypeLabel } from '../constant/business'
import { policyDocuments, standardDocuments } from '../constant/mockDocuments'

export type SearchGroupKey = 'engineering' | 'tender' | 'project' | 'document' | 'media' | 'notice'

export type SearchItem = {
  key: string
  title: string
  subtitle: string
  to: string
  group: SearchGroupKey
}

export type SearchResult = {
  group: SearchGroupKey
  label: string
  items: SearchItem[]
}

export const SEARCH_GROUP_ORDER: SearchGroupKey[] = [
  'engineering', 'tender', 'project', 'document', 'media', 'notice',
]

const GROUP_LABELS: Record<SearchGroupKey, string> = {
  engineering: '工程量',
  tender: '标段',
  project: '项目区',
  document: '资料文件',
  media: '现场影音',
  notice: '通知单',
}

function match(text: string | null | undefined, keyword: string): boolean {
  if (!text) return false
  return text.toLowerCase().includes(keyword)
}

/** 从数据常量检索所有业务元素（已过滤软删除） */
export function searchAll(rawQuery: string): SearchResult[] {
  const keyword = rawQuery.trim().toLowerCase()
  if (!keyword) return []

  const buckets: Record<SearchGroupKey, SearchItem[]> = {
    engineering: [], tender: [], project: [], document: [], media: [], notice: [],
  }

  // 工程量：名称 / 类型编码 / 类型中文名
  for (const row of alive(DB_DATA.project_type)) {
    if (
      match(row.name, keyword) ||
      match(row.type, keyword) ||
      match(ENGINEERING_TYPE_LABELS[row.type], keyword)
    ) {
      buckets.engineering.push({
        key: `engineering-${row.id}`,
        title: row.name,
        subtitle: `${engineeringTypeLabel(row.type)} · ${row.standards ?? '规格未填'}`,
        to: `/engineering/${row.id}`,
        group: 'engineering',
      })
    }
  }

  for (const row of alive(DB_DATA.tender)) {
    if (match(row.tender_name, keyword) || match(row.company, keyword) || match(row.leader, keyword)) {
      buckets.tender.push({
        key: `tender-${row.id}`,
        title: row.tender_name,
        subtitle: `${row.company ?? '未填中标单位'} · ${row.leader ?? '负责人未填'}`,
        to: `/tenders/${row.id}`,
        group: 'tender',
      })
    }
  }

  for (const row of alive(DB_DATA.project)) {
    if (match(row.project_name, keyword) || match(row.company, keyword) || match(row.leader, keyword)) {
      buckets.project.push({
        key: `project-${row.id}`,
        title: row.project_name,
        subtitle: `${row.company ?? '未填中标公司'} · ${row.leader ?? '负责人未填'}`,
        to: `/projects/${row.id}`,
        group: 'project',
      })
    }
  }

  for (const row of alive(DB_DATA.tender_data)) {
    if (match(row.title, keyword) || match(row.type, keyword) || match(row.remark, keyword)) {
      buckets.document.push({
        key: `tender-data-${row.id}`,
        title: row.title,
        subtitle: `${row.type ?? '未分类'} · 标段资料`,
        to: `/tenders/${row.tender_id ?? ''}`,
        group: 'document',
      })
    }
  }

  // 政策 / 规范 mock 文件
  for (const doc of [...policyDocuments, ...standardDocuments]) {
    if (match(doc.title, keyword) || match(doc.category, keyword)) {
      buckets.document.push({
        key: doc.id,
        title: doc.title,
        subtitle: `${doc.category ?? (doc.level ? `${doc.level} 级规范` : '文件')} · PDF`,
        to: `/documents/${doc.id}`,
        group: 'document',
      })
    }
  }

  for (const row of alive(DB_DATA.video)) {
    if (match(row.title, keyword) || match(row.type, keyword) || match(row.remark, keyword)) {
      buckets.media.push({
        key: `video-${row.id}`,
        title: row.title,
        subtitle: `${row.type ?? '未分类'} · 现场影音`,
        to: `/engineering?focus=video-${row.id}`,
        group: 'media',
      })
    }
  }

  for (const row of alive(DB_DATA.notice)) {
    if (match(row.num, keyword) || match(row.pro_type_name, keyword) || match(row.content, keyword)) {
      buckets.notice.push({
        key: `notice-${row.id}`,
        title: row.num ?? '未编号通知',
        subtitle: `${row.pro_type_name ?? '未关联工程'} · ${row.type ?? '未分类'}`,
        to: `/engineering/${row.pro_type_id ?? ''}`,
        group: 'notice',
      })
    }
  }

  return SEARCH_GROUP_ORDER
    .map((group) => ({ group, label: GROUP_LABELS[group], items: buckets[group] }))
    .filter((result) => result.items.length > 0)
}

/** 关键词高亮片段（返回纯文本与命中标记，避免注入 HTML） */
export function highlightParts(text: string, keyword: string): { text: string; hit: boolean }[] {
  const key = keyword.trim().toLowerCase()
  if (!key) return [{ text, hit: false }]
  const parts: { text: string; hit: boolean }[] = []
  const lower = text.toLowerCase()
  let cursor = 0
  let index = lower.indexOf(key, cursor)
  while (index !== -1) {
    if (index > cursor) parts.push({ text: text.slice(cursor, index), hit: false })
    parts.push({ text: text.slice(index, index + key.length), hit: true })
    cursor = index + key.length
    index = lower.indexOf(key, cursor)
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), hit: false })
  return parts
}
