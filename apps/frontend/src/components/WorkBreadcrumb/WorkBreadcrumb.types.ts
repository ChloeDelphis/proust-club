import type { PartResponse, VolumeResponse } from '../../api/volume'

export interface WorkBreadcrumbProps {
  volume: Pick<VolumeResponse, 'id' | 'title' | 'position'> | null
  part: Pick<PartResponse, 'id' | 'title'> | null
  onSelectAllWork: () => void
  onSelectVolume: () => void
  onSelectPart: (partId: number, volumeId: number) => void
}
