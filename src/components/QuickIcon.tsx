import type { ReactNode } from 'react'

type QuickIconProps = {
  name: string
}

const paths: Record<string, ReactNode> = {
  query: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.5 15.5 4.5 4.5" />
    </>
  ),
  notice: (
    <>
      <path d="M6 3.5h9l4 4v13H6z" />
      <path d="M14.5 3.5v4H19M9 12h7M9 15.5h5" />
    </>
  ),
  road: (
    <>
      <path d="M8 3.5 5 20.5M16 3.5l3 17" />
      <path d="M12 5v2.5M12 11v2.5M12 17v2.5" />
    </>
  ),
  bridge: (
    <>
      <path d="M3 15c3.6-6.5 6.2-9 9-9s5.4 2.5 9 9" />
      <path d="M3 18h18M7 15v3M12 12.5V18M17 15v3" />
    </>
  ),
  well: (
    <>
      <circle cx="12" cy="14" r="4.5" />
      <path d="M7.5 14h9M12 9.5V4.5M8 4.5h8" />
    </>
  ),
  dam: (
    <>
      <path d="M5 19 9 5h6l4 14" />
      <path d="M5 19h14M9.5 12h5" />
    </>
  ),
  pool: (
    <>
      <path d="M12 3.5c3 3.4 5 6.2 5 9a5 5 0 0 1-10 0c0-2.8 2-5.6 5-9z" />
      <path d="M9.5 12.5c.8 1 1.8 1.5 2.5 1.5" />
    </>
  ),
  electric: (
    <>
      <path d="M13 2.5 5.5 13h4.5L10 21.5 18.5 10h-4.5L13 2.5z" />
    </>
  ),
  smart: (
    <>
      <rect x="7" y="7" width="10" height="10" rx="2" />
      <path d="M12 1v3M12 20v3M1 12h3M20 12h3M10 12h4" />
    </>
  ),
  map: (
    <>
      <path d="m3.5 6.5 5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z" />
      <path d="M9 4.5v13M15 6.5v13" />
    </>
  ),
  navigation: (
    <>
      <path d="M20.5 3.5 3.5 10.8l7.2 2.5 2.5 7.2z" />
      <path d="m10.7 13.3 9.8-9.8" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c0-3.6 3.1-5.5 7-5.5s7 1.9 7 5.5" />
    </>
  ),
  knowledge: (
    <>
      <path d="M12 6.5C9.8 5 7.3 4.5 4 5v13c3.3-.5 5.8 0 8 1.5 2.2-1.5 4.7-2 8-1.5V5c-3.3-.5-5.8 0-8 1.5z" />
      <path d="M12 6.5v13" />
    </>
  ),
  project: (
    <>
      <path d="M4 20V6l8-3 8 3v14" />
      <path d="M4 20h16M9 20v-5h6v5M8 9h1M15 9h1M8 12h1M15 12h1" />
    </>
  ),
  section: (
    <>
      <path d="M5 4v16M19 4v16" />
      <path d="M9 7h6M9 12h6M9 17h6" />
    </>
  ),
  policy: (
    <>
      <path d="M6 3.5h9l4 4v13H6z" />
      <path d="M14.5 3.5v4H19M9 12h7M9 15.5h5" />
    </>
  ),
  standard: (
    <>
      <path d="M5 4.5h6a2 2 0 0 1 2 2V20a2 2 0 0 0-2-1.5H5z" />
      <path d="M19 4.5h-6a2 2 0 0 0-2 2V20a2 2 0 0 1 2-1.5h6z" />
    </>
  ),
  'construction-log': (
    <>
      <path d="M6 3.5h9l4 4v13H6z" />
      <path d="M14.5 3.5v4H19M9 12h5M9 16h7" />
    </>
  ),
  'supervision-log': (
    <>
      <path d="M12 3.5 4.5 6.5v5c0 4.6 3 7.8 7.5 9 4.5-1.2 7.5-4.4 7.5-9v-5z" />
      <path d="m8.5 12 2.5 2.5 4.5-5" />
    </>
  ),
  approval: (
    <>
      <path d="M6 3.5h9l4 4v13H6z" />
      <path d="M14.5 3.5v4H19M9 11.5h6M9 15h4" />
      <path d="m13.5 15 1.5 1.5 2.8-3" />
    </>
  ),
  'notice-order': (
    <>
      <path d="M6 3.5h9l4 4v13H6z" />
      <path d="M14.5 3.5v4H19M9 11h6M9 14.5h3" />
      <circle cx="16.5" cy="17" r="2.5" />
      <path d="m15.4 17.1 0.9 0.9 1.6-1.7" />
    </>
  ),
  fund: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2.5" />
      <path d="M3 10h18M16 14.5h2.5" />
      <circle cx="8" cy="14.5" r="1.6" />
    </>
  ),
  milestone: (
    <>
      <path d="M6 21V3.5" />
      <path d="M6 4.5h11.5l-2.6 3.8 2.6 3.7H6" />
      <path d="M3.5 21h8" />
    </>
  ),
}

export default function QuickIcon({ name }: QuickIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {paths[name] ?? paths.query}
    </svg>
  )
}
