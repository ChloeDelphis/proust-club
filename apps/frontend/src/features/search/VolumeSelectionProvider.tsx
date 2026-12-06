import { useCallback, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useGuestQuoteSave } from './useGuestQuoteSave'
import { VolumeSelectionContext } from './volumeSelectionContext'

export default function VolumeSelectionProvider({ children }: { children: ReactNode }) {
  const { draft } = useGuestQuoteSave()
  const [selectedVolumeId, setSelectedVolumeId] = useState<number | null>(() => draft?.volumeId ?? null)
  const [selectedPartId, setSelectedPartId] = useState<number | null>(() => draft?.partId ?? null)
  const [selectionRevision, setSelectionRevision] = useState(0)
  const selectVolume = useCallback((id: number | null) => {
    setSelectionRevision(revision => revision + 1)
    if (id === null) {
      setSelectedVolumeId(null)
      setSelectedPartId(null)
      return
    }

    if (selectedVolumeId === id && selectedPartId !== null) {
      setSelectedPartId(null)
      return
    }
    setSelectedVolumeId(current => current === id ? null : id)
    setSelectedPartId(null)
  }, [selectedPartId, selectedVolumeId])
  const selectPart = useCallback((partId: number, volumeId: number) => {
    setSelectionRevision(revision => revision + 1)
    setSelectedVolumeId(volumeId)
    setSelectedPartId(current => current === partId ? null : partId)
  }, [])
  const value = useMemo(
    () => ({ selectedVolumeId, selectedPartId, selectionRevision, selectVolume, selectPart }),
    [selectedVolumeId, selectedPartId, selectionRevision, selectVolume, selectPart],
  )

  return (
    <VolumeSelectionContext.Provider value={value}>
      {children}
    </VolumeSelectionContext.Provider>
  )
}
