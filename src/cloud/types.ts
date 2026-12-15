export type CloudUser = {
  id: string
  email: string | null
  displayName: string | null
}

export type CloudProfile = {
  userId: string
  accessStatus: 'waitlist' | 'active' | 'suspended'
  displayName: string | null
}

export type CloudLesson = {
  id?: string
  workspacePath: string
  pattern: string
  instruction: string
  success: boolean
  uses: number
  updatedAt: string
}

export type CloudToolUsage = {
  provider: string
  modelId?: string
  estimatedTokens: number
  toolCalls: number
  durationMs: number
  success: boolean
}

export type CloudApiResponse<T> = {
  data?: T
  error?: string
  code?: string
}

export type CloudDevice = {
  id: string
  name: string
  appVersion: string
  platform: string
  providers: string[]
  lastSeenAt: string
  createdAt: string
  current: boolean
}
