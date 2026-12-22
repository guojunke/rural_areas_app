type ProjectDescriptionProps = {
  /** 项目描述原文（后端返回的纯文本，可能包含换行） */
  text: string | null | undefined
  /** 附加类名，用于在不同页面控制字号与间距 */
  className?: string
}

/**
 * 项目描述展示组件。
 * HTML 默认会折叠文本中的换行与连续空格，导致多段描述挤成一整段；
 * 这里按换行符拆成独立段落渲染，再由 CSS 的 text-indent 实现中文首行缩进。
 */
export default function ProjectDescription({ text, className }: ProjectDescriptionProps) {
  const paragraphs = (text ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  if (paragraphs.length === 0) return null

  return (
    <div className={className ? `project-desc ${className}` : 'project-desc'}>
      {paragraphs.map((line, index) => (
        <p key={index}>{line}</p>
      ))}
    </div>
  )
}
