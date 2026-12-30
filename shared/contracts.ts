export type ApiErrorCode =
  | 'BAD_REQUEST'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'INTERNAL_ERROR'

export interface ApiError {
  error: {
    code: ApiErrorCode
    message: string
    requestId: string
  }
}

export interface GuestSessionRequest {
  displayName?: string
}

export interface GuestSessionResponse {
  accessToken: string
  user: {
    id: string
    displayName: string
  }
  session: {
    id: string
    expiresAt: string
  }
}

export interface HealthResponse {
  ok: true
  service: 'semester-quest-api'
  phase: 'foundation'
  requestId: string
}

export interface SessionResponse {
  authenticated: boolean
  user?: {
    id: string
    displayName: string
  }
  session?: {
    id: string
    expiresAt: string
  }
}
