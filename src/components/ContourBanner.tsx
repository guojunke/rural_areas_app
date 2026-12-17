import type { ReactNode } from 'react'

type ContourBannerProps = {
  className?: string
  children?: ReactNode
}

/**
 * 主题色等高线横幅：用 SVG 细线营造地形图般的流动感，色值取自 themes.css。
 * 线条只做装饰，内容通过 children 叠加在上层。
 */
export default function ContourBanner({ className = '', children }: ContourBannerProps) {
  return (
    <div className={`contour-banner ${className}`.trim()}>
      <svg
        className="contour-banner__art"
        viewBox="0 0 1200 220"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M-30 18 C 190 6, 410 34, 640 18 S 1050 4, 1230 20" opacity="0.38" />
        <path d="M-30 34 C 200 22, 430 50, 660 32 S 1060 18, 1230 36" opacity="0.5" />
        <path d="M-30 52 C 180 38, 420 70, 650 50 S 1070 34, 1230 54" opacity="0.44" />
        <path d="M-30 70 C 210 54, 440 88, 680 68 S 1080 52, 1230 72" opacity="0.58" />
        <path d="M-30 88 C 190 72, 430 106, 670 86 S 1090 70, 1230 90" opacity="0.4" />
        <path d="M-30 106 C 220 90, 450 124, 690 104 S 1100 88, 1230 108" opacity="0.54" />
        <path d="M-30 124 C 180 110, 420 142, 660 122 S 1080 106, 1230 126" opacity="0.46" />
        <path d="M-30 142 C 210 126, 460 160, 700 140 S 1110 124, 1230 144" opacity="0.6" />
        <path d="M-30 160 C 190 146, 430 178, 670 158 S 1090 142, 1230 162" opacity="0.42" />
        <path d="M-30 178 C 220 162, 450 196, 700 176 S 1110 160, 1230 180" opacity="0.52" />
        <path d="M-30 196 C 180 182, 430 214, 680 194 S 1080 178, 1230 198" opacity="0.36" />
      </svg>
      {children ? <div className="contour-banner__content">{children}</div> : null}
    </div>
  )
}
