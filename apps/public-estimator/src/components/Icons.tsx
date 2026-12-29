import type { ReactNode } from 'react'

type IconName = 'arrow' | 'back' | 'down' | 'grid' | 'machine' | 'check' | 'close' | 'spark' | 'pin' | 'download' | 'tank' | 'flame'
const paths: Record<IconName, ReactNode> = {
  arrow: <><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></>,
  back: <><path d="M19 12H5"/><path d="m11 6-6 6 6 6"/></>,
  down: <path d="m6 9 6 6 6-6"/>,
  grid: <><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 12h16m-8-8v16"/></>,
  machine: <><rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="13" r="4"/><path d="M8 6h1m4 0h3"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  spark: <><path d="M12 2v20M2 12h20"/><path d="m5 5 14 14M19 5 5 19"/></>,
  pin: <><path d="M20 10c0 5-8 10-8 10S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
  download: <path d="M12 3v12m-4-4 4 4 4-4m-11 4v5h14v-5"/>,
  tank: <><ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 4 14 4 14 0V6M5 12c0 4 14 4 14 0"/></>,
  flame: <path d="M12 22c-4 0-7-3-7-7 0-3 2-5 4-7 0 2 1 2 2 3 2-3 2-5 2-8 4 4 6 7 6 11 0 5-3 8-7 8Z"/>,
}

export const Icon = ({ name, size = 20 }: { name: IconName; size?: number }) => (
  <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
    {paths[name]}
  </svg>
)
