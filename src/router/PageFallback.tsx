/** 路由懒加载时的轻量占位 */
export default function PageFallback() {
  return (
    <div className="shell" style={{ padding: 'var(--space-6) 0', color: 'var(--color-muted)' }} role="status">
      页面加载中…
    </div>
  )
}
