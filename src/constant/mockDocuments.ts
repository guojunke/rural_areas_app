/** mock 政策/规范文件数据。真实数据后续由数据中台接口替换，保持结构一致。 */

export type MockDocument = {
  id: string
  title: string
  fileType: 'pdf'
  publishDate: string
  /** 预览地址：mock 阶段为空，页面展示占位说明 */
  url: string
  /** 规范文件层级：1 一级 / 2 二级 / 3 三级 */
  level?: 1 | 2 | 3
  /** 政策文件分类 */
  category?: string
}

export const policyDocuments: MockDocument[] = [
  { id: 'pol-1', title: '关于推进高标准农田建设的实施意见', fileType: 'pdf', publishDate: '2026-10-18', url: '', category: '国家政策' },
  { id: 'pol-2', title: '农田建设项目管理办法', fileType: 'pdf', publishDate: '2026-09-26', url: '', category: '国家政策' },
  { id: 'pol-3', title: '河南省高标准农田建设规划（2026—2030年）', fileType: 'pdf', publishDate: '2026-08-12', url: '', category: '省级政策' },
  { id: 'pol-4', title: '关于进一步加强农田建设资金管理的通知', fileType: 'pdf', publishDate: '2026-07-30', url: '', category: '省级政策' },
  { id: 'pol-5', title: '泌阳县高标准农田建设项目实施方案', fileType: 'pdf', publishDate: '2026-06-15', url: '', category: '县级文件' },
  { id: 'pol-6', title: '关于印发农田建设竣工验收办法的通知', fileType: 'pdf', publishDate: '2026-05-08', url: '', category: '县级文件' },
]

export const standardDocuments: MockDocument[] = [
  { id: 'std-1', title: '高标准农田建设通则（GB/T 30600）', fileType: 'pdf', publishDate: '2026-04-20', url: '', level: 1 },
  { id: 'std-2', title: '农田建设质量标准与验收规范', fileType: 'pdf', publishDate: '2026-04-18', url: '', level: 1 },
  { id: 'std-3', title: '机井工程施工技术规程', fileType: 'pdf', publishDate: '2026-04-15', url: '', level: 2 },
  { id: 'std-4', title: '田间道路工程施工技术规范', fileType: 'pdf', publishDate: '2026-04-12', url: '', level: 2 },
  { id: 'std-5', title: '道路路基压实度检测细则', fileType: 'pdf', publishDate: '2026-04-10', url: '', level: 3 },
  { id: 'std-6', title: '混凝土构件强度检验评定标准', fileType: 'pdf', publishDate: '2026-04-08', url: '', level: 3 },
  { id: 'std-7', title: '农田灌溉与排水工程施工规范', fileType: 'pdf', publishDate: '2026-04-05', url: '', level: 2 },
]

export const LEVEL_LABELS: Record<number, string> = {
  1: '一级规范',
  2: '二级规范',
  3: '三级规范',
}

export function findDocument(id: string): MockDocument | undefined {
  return [...policyDocuments, ...standardDocuments].find((doc) => doc.id === id)
}
