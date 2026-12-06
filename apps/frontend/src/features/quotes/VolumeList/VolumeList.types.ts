interface VolumeListBaseProps {
  selectedVolumeId: number | null
  onSelectVolume: (id: number | null) => void
}

export type VolumeListProps = VolumeListBaseProps & (
  | {
      showParts?: false
      selectedPartId?: never
      onSelectPart?: never
    }
  | {
      showParts: true
      selectedPartId: number | null
      onSelectPart: (partId: number, volumeId: number) => void
    }
)
