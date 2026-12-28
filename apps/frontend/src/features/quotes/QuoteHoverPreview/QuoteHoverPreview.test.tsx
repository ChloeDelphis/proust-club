import { render, screen } from '@testing-library/react'
import QuoteHoverPreview from './QuoteHoverPreview'

describe('QuoteHoverPreview', () => {
  it('shows the full text when short enough', () => {
    render(<QuoteHoverPreview text="Il y avait déjà bien des années" />)
    expect(screen.getByRole('tooltip')).toHaveTextContent('Il y avait déjà bien des années')
  })

  it('keeps the matched words visible in long quotes and preserves accents', () => {
    render(<QuoteHoverPreview text={'Longtemps '.repeat(30) + 'un jour d’Été.'} query="d'ete" />)
    expect(screen.getByText('d’Été', { selector: 'mark' })).toBeInTheDocument()
    expect(screen.getByRole('tooltip').textContent).toMatch(/^…/)
  })

  it('truncates long text with an ellipsis', () => {
    const longText = 'a'.repeat(200)
    render(<QuoteHoverPreview text={longText} />)
    const content = screen.getByRole('tooltip').textContent ?? ''
    expect(content.endsWith('…')).toBe(true)
    expect(content.length).toBeLessThan(longText.length)
  })
})
