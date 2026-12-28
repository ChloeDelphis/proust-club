import type { TagResponse } from '../../../api/tag'

function normalize(value: string) {
  return value.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

export function filteredTags(tags: TagResponse[], search: string) {
  const term = normalize(search)
  return tags.filter(tag => normalize(tag.name).includes(term)).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}
