import type { PartResponse, VolumeResponse } from '../../api/volume'

export interface WorkBreadcrumbProps {
  volume: Pick<VolumeResponse, 'title' | 'position'> | null
  part: Pick<PartResponse, 'title'> | null
  onSelectAllWork: () => void
  onSelectVolume: () => void
}
