import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import * as jobs from '../../../api/jobs'
import * as auth from '../../../api/auth'
import { ApiError } from '../../../api/client'
import AdminLayout from '../AdminLayout'
import JobsPage from './JobsPage'

vi.mock('../../../api/jobs')
vi.mock('../../../api/auth')

const user: auth.UserResponse = {
  role: 'ADMIN', email: 'admin@example.test', emailVerified: true, username: null, uuid: 'admin',
}
const run: jobs.Execution = {
  jobName: 'token-cleanup', id: 'one', status: 'SUCCESS', triggerType: 'MANUAL',
  startedAt: '2026-03-29T05:00:00Z', finishedAt: '2026-03-29T05:00:01Z', durationMs: 1000,
  partialChanges: false, errorCode: null, interruptionDetectedAt: null,
  result: { passwordResetTokensDeleted: 2, emailVerificationTokensDeleted: 3 },
}
const tokens: jobs.Job = {
  jobName: 'token-cleanup', nameKey: 'adminJobs.token-cleanup.name', descriptionKey: 'adminJobs.token-cleanup.description',
  schedulingEnabled: false, manualAllowed: true, cron: '0 0 0 * * *', zone: 'Europe/Paris',
  nextScheduledAt: null, lastExecution: null, lastSuccessfulExecution: null,
}
const notifications: jobs.Job = {
  jobName: 'admin-notification-retention', nameKey: 'adminJobs.admin-notification-retention.name',
  descriptionKey: 'adminJobs.admin-notification-retention.description', schedulingEnabled: true, manualAllowed: false,
  cron: '0 15 3 * * *', zone: 'Europe/Paris', nextScheduledAt: '2026-03-30T01:15:00Z',
  lastExecution: { ...run, jobName: 'admin-notification-retention', result: { deletedCount: 7, batches: 1, batchLimitReached: false } },
  lastSuccessfulExecution: null,
}
const retention: jobs.HistoryRetention = {
  retentionDays: 90, total: 0, eligible: 0, oldestClosedAt: null,
  cron: '0 45 3 * * *', zone: 'Europe/Paris', nextScheduledAt: '2026-03-30T01:45:00Z',
}
const historyPath = '/admin/jobs/token-cleanup/executions'
const page = { results: [run], total: 1, page: 0, size: 10 }

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((accept, fail) => {
    resolve = accept
    reject = fail
  })
  return { promise, resolve, reject }
}

function show(path = '/admin/jobs') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin/login" element={<p>Connexion</p>} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<p>Tableau de bord</p>} />
          <Route path="jobs" element={<JobsPage />} />
          <Route path="jobs/:jobName?/executions" element={<JobsPage history />} />
        </Route>
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>)
  return userEvent.setup()
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(auth.getCurrentUser).mockResolvedValue(user)
  vi.mocked(jobs.getJobs).mockResolvedValue([tokens, notifications])
  vi.mocked(jobs.getHistoryRetention).mockResolvedValue(retention)
  vi.mocked(jobs.getHistory).mockResolvedValue(page)
})

it('protège les liens directs vers les historiques', async () => {
  vi.mocked(auth.getCurrentUser).mockResolvedValue({ ...user, role: 'USER' })
  show(historyPath)
  expect(await screen.findByText('Connexion')).toBeInTheDocument()
  expect(jobs.getHistory).not.toHaveBeenCalled()
  expect(jobs.getJobs).not.toHaveBeenCalled()
  expect(jobs.getHistoryRetention).not.toHaveBeenCalled()
})

it('navigue entre les pages et distingue planification et résultat', async () => {
  const ui = show('/admin')
  await ui.click(await screen.findByRole('link', { name: 'Traitements planifiés' }))
  const card = await screen.findByRole('article', { name: 'Nettoyage des tokens' })
  expect(card).toHaveTextContent('Tables : identity.password_reset_tokens et identity.email_verification_tokens')
  expect(await screen.findByText('Horaires affichés en heure de Paris (Europe/Paris).')).toBeInTheDocument()
  const notificationCard = screen.getByRole('article', { name: 'Nettoyage des notifications' })
  expect(notificationCard).toHaveTextContent('Table : admin.admin_notification_outbox')
  expect(within(card).getByText('Planification désactivée')).toBeInTheDocument()
  expect(within(card).getByText('Aucun historique conservé')).toBeInTheDocument()
  expect(within(card).getByRole('button', { name: 'Exécuter' })).toBeEnabled()
  expect(screen.getAllByRole('button', { name: 'Exécuter' })).toHaveLength(1)
  expect(within(notificationCard).getAllByRole('term').map(term => term.textContent))
    .toEqual(['Dernière exécution', 'Statut', 'Durée', 'Notifications supprimées'])
  expect(within(notificationCard).getByText('7')).toBeInTheDocument()
  expect(screen.queryByText('Prochaine échéance')).not.toBeInTheDocument()
  expect(card).toHaveTextContent('00 h 00')
  expect(notificationCard).toHaveTextContent('03 h 15')
  expect(screen.getAllByText(/Europe\/Paris/)).toHaveLength(1)
  await ui.click(screen.getByRole('link', { name: 'Vue d’ensemble' }))
  expect(screen.getByText('Tableau de bord')).toBeInTheDocument()
})

it('affiche les suppressions cumulées des tokens et les lots validés avant un échec', async () => {
  vi.mocked(jobs.getJobs).mockResolvedValue([
    { ...tokens, lastExecution: run },
    { ...notifications, lastExecution: { ...notifications.lastExecution!, status: 'FAILED', partialChanges: true } },
  ])
  show()
  const card = await screen.findByRole('article', { name: 'Nettoyage des tokens' })
  expect(within(card).getByText('Tokens supprimés')).toBeInTheDocument()
  expect(within(card).getByText('5')).toBeInTheDocument()
  const partial = screen.getByRole('article', { name: 'Nettoyage des notifications' })
  expect(within(partial).getByText('Échec partiel')).toBeInTheDocument()
  expect(within(partial).getByText('7')).toBeInTheDocument()
})

it('affiche la rétention sans action ni onglet dédié', async () => {
  const ui = show()
  const card = await screen.findByRole('article', { name: 'Nettoyage de l’historique' })
  expect(card).toHaveTextContent('03 h 45')
  expect(card).not.toHaveTextContent('Europe/Paris')
  expect(card).toHaveTextContent('maintenance.job_executions')
  expect(card).toHaveTextContent('Aucune exécution terminée')
  expect(card).not.toHaveTextContent('(0 jour)')
  expect(within(card).getAllByText('0')).toHaveLength(2)
  expect(within(card).queryByRole('button', { name: 'Exécuter' })).not.toBeInTheDocument()
  await ui.click(screen.getByRole('link', { name: 'Historique des exécutions' }))
  expect(within(await screen.findByRole('navigation', { name: 'Traitement' })).getAllByRole('link')).toHaveLength(3)
})

it('explique la date de rétention au survol, au clavier et au toucher', async () => {
  const ui = show()
  const info = await screen.findByRole('button', { name: 'Comment est calculée la durée de conservation ?' })
  expect(info).toHaveAccessibleDescription(/date de détection de l’interruption/)
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  await ui.hover(info)
  expect(screen.getByRole('tooltip')).toBeVisible()
  await ui.unhover(info)
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  await ui.tab({ shift: true })
  expect(info).toHaveFocus()
  expect(screen.getByRole('tooltip')).toBeVisible()
  await ui.keyboard('{Escape}')
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  await ui.pointer({ keys: '[TouchA]', target: info })
  expect(screen.getByRole('tooltip')).toBeVisible()
  await ui.pointer({ keys: '[TouchA]', target: document.body })
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
})

it.each([
  [23, '(0 jour)'],
  [24, '(1 jour)'],
  [71, '(2 jours)'],
] as const)('affiche l’ancienneté en jours complets après %i heures', async (hours, age) => {
  const oldestClosedAt = new Date(Date.now() - hours * 3_600_000).toISOString()
  vi.mocked(jobs.getHistoryRetention).mockResolvedValue({ ...retention, total: 1, oldestClosedAt })
  show()
  const card = await screen.findByRole('article', { name: 'Nettoyage de l’historique' })
  expect(within(card).getByText(age).querySelector('time')).toHaveAttribute('datetime', oldestClosedAt)
})

it('affiche les compteurs, la plus ancienne exécution terminée et la durée configurée', async () => {
  vi.mocked(jobs.getHistoryRetention).mockResolvedValue({
    ...retention, total: 703, eligible: 501, retentionDays: 1, oldestClosedAt: run.startedAt,
  })
  show()
  const card = await screen.findByRole('article', { name: 'Nettoyage de l’historique' })
  expect(card).toHaveTextContent('dont le délai de conservation est écoulé')
  expect(card).toHaveTextContent('Exécutions conservées703')
  expect(card).toHaveTextContent('Exécutions à purger501')
  expect(card).toHaveTextContent('Durée de conservation1 jour')
  expect(card).toHaveTextContent('Plus ancienne exécution terminée')
  expect(card.querySelector('time')).toHaveAttribute('datetime', run.startedAt)
})

it('conserve les autres cartes si les indicateurs sont indisponibles', async () => {
  vi.mocked(jobs.getHistoryRetention).mockRejectedValue(new Error())
  show()
  const card = await screen.findByRole('article', { name: 'Nettoyage de l’historique' })
  expect(await within(card).findByRole('alert')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Exécuter' })).toBeEnabled()
})

it('ouvre tous les traitements par défaut et consulte le détail du bon traitement', async () => {
  const notification = { ...notifications.lastExecution!, id: 'notice' }
  vi.mocked(jobs.getHistory).mockResolvedValue({ ...page, results: [notification, run], total: 2 })
  vi.mocked(jobs.getExecution).mockResolvedValue(notification)
  const ui = show()
  await ui.click(await screen.findByRole('link', { name: 'Historique des exécutions' }))
  expect(await screen.findByRole('columnheader', { name: 'Traitement' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Tous' })).toHaveAttribute('aria-current', 'page')
  expect(jobs.getHistory).toHaveBeenCalledWith(undefined, expect.objectContaining({ page: 0, size: 10 }), expect.any(AbortSignal))
  await ui.click(screen.getByRole('button', { name: /Détail du .*Notifications/ }))
  expect(jobs.getExecution).toHaveBeenCalledWith(notifications.jobName, 'notice', expect.any(AbortSignal))
})

it('conserve les filtres et revient à la première page en changeant d’onglet', async () => {
  vi.mocked(jobs.getHistory).mockImplementation(async (_, params) => ({ ...page, total: 11, page: params.page! }))
  const ui = show('/admin/jobs/executions')
  await ui.selectOptions(await screen.findByLabelText('Statut'), 'SUCCESS')
  await ui.click(await screen.findByLabelText('Page suivante'))
  await screen.findByText('2 / 2')
  await ui.click(screen.getByRole('link', { name: 'Tokens' }))
  await screen.findByText('1 / 2')
  expect(screen.queryByRole('columnheader', { name: 'Traitement' })).not.toBeInTheDocument()
  expect(jobs.getHistory).toHaveBeenLastCalledWith('token-cleanup',
    expect.objectContaining({ page: 0, status: 'SUCCESS' }), expect.any(AbortSignal))
})

it('conserve les cartes pendant une actualisation et masque les données en cas de refus', async () => {
  const refresh = deferred<jobs.Job[]>()
  vi.mocked(jobs.getJobs).mockResolvedValueOnce([tokens]).mockReturnValueOnce(refresh.promise)
  show()
  await screen.findByRole('article', { name: 'Nettoyage des tokens' })
  expect(screen.queryByRole('button', { name: 'Actualiser' })).not.toBeInTheDocument()
  fireEvent(document, new Event('visibilitychange', { bubbles: true }))
  await waitFor(() => expect(jobs.getJobs).toHaveBeenCalledTimes(2))
  expect(screen.getByRole('article', { name: 'Nettoyage des tokens' })).toBeInTheDocument()
  refresh.reject(new ApiError(403))
  expect(await screen.findByRole('alert')).toHaveTextContent('Accès refusé')
  expect(screen.queryByRole('article')).not.toBeInTheDocument()
})

it('signale une erreur de chargement sans bouton et permet de changer de filtre', async () => {
  vi.mocked(jobs.getHistory).mockRejectedValueOnce(new Error())
  const ui = show(historyPath)
  expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de récupérer les données.')
  expect(screen.queryByRole('button', { name: /Actualiser|Réessayer/ })).not.toBeInTheDocument()
  await ui.selectOptions(screen.getByLabelText('Statut'), 'SUCCESS')
  await screen.findByText('5 tokens supprimés')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('annule ou confirme une seule fois et affiche les compteurs du POST', async () => {
  const pending = deferred<Awaited<ReturnType<typeof jobs.cleanTokens>>>()
  vi.mocked(jobs.cleanTokens).mockReturnValue(pending.promise)
  const ui = show('/admin/jobs/executions')
  await screen.findByText('5 tokens supprimés')
  expect(jobs.getHistoryRetention).not.toHaveBeenCalled()
  await ui.click(screen.getByText('← Traitements planifiés'))
  await ui.click(await screen.findByText('Exécuter'))
  const previous = vi.mocked(jobs.getJobs).mock.calls.length
  await ui.click(screen.getByText('Annuler'))
  expect(jobs.cleanTokens).not.toHaveBeenCalled()
  await ui.click(screen.getByText('Exécuter'))
  expect(screen.getByRole('dialog')).toHaveTextContent('tous les comptes')
  await ui.dblClick(screen.getByText('Exécuter le nettoyage'))
  expect(await screen.findByText('Nettoyage en cours…')).toBeDisabled()
  expect(jobs.cleanTokens).toHaveBeenCalledOnce()
  pending.resolve({
    trigger: 'MANUAL', status: 'SUCCESS', startedAt: run.startedAt, finishedAt: run.finishedAt!,
    passwordResetTokensDeleted: 2, emailVerificationTokensDeleted: 3, totalDeleted: 5, durationMs: 1000,
  })
  expect(await screen.findByText('Nettoyage terminé')).toBeInTheDocument()
  expect(screen.getByText('5')).toBeInTheDocument()
  expect(jobs.getHistoryRetention).toHaveBeenCalledTimes(2)
  expect(jobs.getJobs).toHaveBeenCalledTimes(previous + 1)
  expect(jobs.getHistory).toHaveBeenCalledOnce()
  await ui.click(screen.getByLabelText('Masquer le résultat'))
  expect(screen.queryByText('Nettoyage terminé')).not.toBeInTheDocument()
  await ui.click(screen.getByRole('link', { name: 'Historique des exécutions' }))
  await waitFor(() => expect(jobs.getHistory).toHaveBeenCalledTimes(2))
})

it('actualise le catalogue sans recharger un historique inactif après une erreur réseau', async () => {
  vi.mocked(jobs.cleanTokens).mockRejectedValue(new Error('network'))
  const ui = show(historyPath)
  await screen.findByText('5 tokens supprimés')
  await ui.click(screen.getByText('← Traitements planifiés'))
  await ui.click(await screen.findByText('Exécuter'))
  const previous = vi.mocked(jobs.getJobs).mock.calls.length
  await ui.click(screen.getByText('Exécuter le nettoyage'))
  expect(await screen.findByRole('alert')).toHaveTextContent('Consultez l’historique')
  expect(jobs.getJobs).toHaveBeenCalledTimes(previous + 1)
  expect(jobs.getHistory).toHaveBeenCalledOnce()
})

it('retire une exécution terminée du tableau filtré après actualisation du détail', async () => {
  const running: jobs.Execution = { ...run, status: 'RUNNING', result: null, durationMs: null, finishedAt: null }
  vi.mocked(jobs.getHistory).mockResolvedValue({ ...page, results: [running] })
  vi.mocked(jobs.getExecution).mockResolvedValueOnce(running).mockResolvedValue(run)
  const ui = show(historyPath)
  await ui.selectOptions(await screen.findByLabelText('Statut'), 'RUNNING')
  await ui.click(await screen.findByText('Détail'))
  const dialog = within(await screen.findByRole('dialog'))
  vi.mocked(jobs.getHistory).mockResolvedValue({ ...page, results: [], total: 0 })
  await ui.click(await dialog.findByRole('button', { name: 'Actualiser' }))
  expect(await dialog.findByText('Réussite')).toBeInTheDocument()
  await ui.click(dialog.getByRole('button', { name: 'Fermer' }))
  expect(await screen.findByText('Aucune exécution ne correspond à ces filtres.')).toBeInTheDocument()
  expect(jobs.getHistory).toHaveBeenLastCalledWith('token-cleanup', expect.objectContaining({ status: 'RUNNING' }), expect.any(AbortSignal))
})

it('affiche le fuseau dérogatoire et conserve les heures d’exécution de Paris', async () => {
  vi.mocked(jobs.getJobs).mockResolvedValue([{ ...tokens, zone: 'UTC', schedulingEnabled: true,
    lastExecution: { ...run, startedAt: '2026-07-14T22:15:00Z' } }])
  show()
  const card = await screen.findByRole('article', { name: 'Nettoyage des tokens' })
  expect(card).toHaveTextContent('Tous les jours à 00 h 00 · UTC')
  expect(screen.queryByText(/Horaires affichés/)).not.toBeInTheDocument()
  expect(card).toHaveTextContent(/15 juil.*00:15/)
})

it('inclut les deux occurrences de l’heure répétée en octobre à Paris', async () => {
  show(historyPath)
  fireEvent.change(await screen.findByLabelText('Du'), { target: { value: '2026-10-25' } })
  fireEvent.change(screen.getByLabelText('Au'), { target: { value: '2026-10-25' } })
  await waitFor(() => expect(jobs.getHistory).toHaveBeenLastCalledWith('token-cleanup', expect.objectContaining({
    startedFrom: '2026-10-24T22:00:00.000Z', startedBefore: '2026-10-25T23:00:00.000Z',
  }), expect.any(AbortSignal)))
})

it('combine les filtres à l’heure de Paris, revient à la première page et rejette une période inversée', async () => {
  vi.mocked(jobs.getHistory).mockImplementation(async (_, params) => ({ ...page, total: 11, page: params.page! }))
  const ui = show(historyPath)
  await ui.click(await screen.findByLabelText('Page suivante'))
  await screen.findByText('2 / 2')
  await ui.selectOptions(screen.getByLabelText('Statut'), 'FAILED')
  await screen.findByText('1 / 2')
  await ui.selectOptions(screen.getByLabelText('Déclenchement'), 'MANUAL')
  fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-03-29' } })
  fireEvent.change(screen.getByLabelText('Au'), { target: { value: '2026-03-29' } })
  await waitFor(() => expect(jobs.getHistory).toHaveBeenLastCalledWith('token-cleanup', {
    status: 'FAILED', triggerType: 'MANUAL', page: 0, size: 10,
    startedFrom: '2026-03-28T23:00:00.000Z', startedBefore: '2026-03-29T22:00:00.000Z',
  }, expect.any(AbortSignal)))
  fireEvent.change(screen.getByLabelText('Au'), { target: { value: '2026-03-28' } })
  expect(screen.getByRole('alert')).toHaveTextContent('date de début')
})

it('ignore une ancienne réponse après changement de traitement', async () => {
  const late = deferred<typeof page>()
  vi.mocked(jobs.getHistory).mockReturnValueOnce(late.promise).mockResolvedValueOnce({ ...page, results: [], total: 0 })
  const ui = show(historyPath)
  await ui.click(await screen.findByRole('link', { name: 'Notifications' }))
  await screen.findByText('Aucun historique conservé')
  await act(async () => late.resolve(page))
  expect(screen.queryByText('5 tokens supprimés')).not.toBeInTheDocument()
  expect(vi.mocked(jobs.getHistory).mock.calls[0][2].aborted).toBe(true)
})

it('distingue les échecs et ouvre le détail dédié d’une interruption', async () => {
  const failed: jobs.Execution = { ...run, status: 'FAILED', result: null, errorCode: 'PURGE_FAILED' }
  const partial: jobs.Execution = {
    ...failed, id: 'two', partialChanges: true, result: { deletedCount: 500, batches: 1, batchLimitReached: false },
  }
  const interrupted: jobs.Execution = {
    ...partial, id: 'three', status: 'INTERRUPTED', durationMs: null, finishedAt: null,
    interruptionDetectedAt: run.finishedAt, errorCode: 'PROCESS_INTERRUPTED',
  }
  const running: jobs.Execution = { ...run, id: 'four', status: 'RUNNING', result: null, durationMs: null, finishedAt: null }
  vi.mocked(jobs.getHistory).mockResolvedValue({ ...page, results: [failed, partial, interrupted, running], total: 4 })
  vi.mocked(jobs.getExecution).mockResolvedValue(interrupted)
  const ui = show('/admin/jobs/admin-notification-retention/executions')
  expect(await screen.findByText('Échec')).toBeInTheDocument()
  expect(screen.getByText('Échec partiel')).toBeInTheDocument()
  expect(screen.getAllByText('En cours selon l’historique')[0]).toBeInTheDocument()
  await ui.click(screen.getAllByText('Détail')[2])
  const detail = within(await screen.findByRole('dialog'))
  expect(await detail.findByText('Interruption détectée le')).toBeInTheDocument()
  expect(detail.queryByText('Fin')).not.toBeInTheDocument()
  expect(detail.getByText('Inconnue')).toBeInTheDocument()
  expect(detail.getByText('500')).toBeInTheDocument()
  expect(jobs.getExecution).toHaveBeenCalledWith(notifications.jobName, 'three', expect.any(AbortSignal))
})
