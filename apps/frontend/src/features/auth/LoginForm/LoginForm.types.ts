export interface LoginFormProps {
  pending: boolean
  onSubmit: (params: { email: string; password: string }) => void
}
