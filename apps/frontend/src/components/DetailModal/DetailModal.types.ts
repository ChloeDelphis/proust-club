import type { ReactNode } from 'react'

export interface DetailModalProps {
  paragraphId: number | null
  centerContent: ReactNode
  sideContent: ReactNode
  headerContent?: ReactNode
  ariaLabel: string
  onOpenChange: (open: boolean) => void
  /** Uses a full-screen reader layout on mobile while retaining the two-column desktop layout. */
  mobileReaderLayout?: boolean
  /** Optional typography override so context matches caller-specific center text. */
  contextTextClassName?: string
  /** Disables the × close button — for a caller with its own irreversible action in flight. */
  closeDisabled?: boolean
  /** Adds a subtle veil while a nested dialog is active. */
  isDimmed?: boolean
}
