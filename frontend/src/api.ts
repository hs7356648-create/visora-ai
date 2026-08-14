// Types mirror the FastAPI response schema (backend/app/schemas/detection.py).

export interface Box {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface Detection {
  class_id: number
  name: string
  confidence: number
  box: Box
}

export interface DetectionResponse {
  detections: Detection[]
  count: number
  image_width: number
  image_height: number
  inference_ms: number | null
}

export interface HealthResponse {
  status: string
  version: string
  model: string
  device: string
  state?: 'idle' | 'loading' | 'ready'
}

export interface PhoneSession {
  session_id: string
  short_code: string
  phone_path: string
  expires_at: string
  status: 'waiting' | 'connected' | 'expired'
}

export interface SessionStatus {
  session_id: string
  status: 'waiting' | 'connected' | 'expired'
  expires_at: string
}

export interface ApiError {
  message: string
  status?: number
}

async function parseError(res: Response): Promise<ApiError> {
  try {
    const body = await res.json()
    if (body && typeof body.detail === 'string') {
      return { message: body.detail, status: res.status }
    }
    if (body && typeof body.detail === 'object') {
      return { message: JSON.stringify(body.detail), status: res.status }
    }
  } catch {
    // fall through to generic message
  }
  return { message: `Request failed with status ${res.status}`, status: res.status }
}

async function runDetection(form: FormData): Promise<DetectionResponse> {
  // eslint-disable-next-line no-console
  console.debug('[detect] POST /detect', form.get('file')?.constructor.name, (form.get('file') as File | null)?.size, 'bytes')
  let res: Response
  try {
    res = await fetch('/detect', { method: 'POST', body: form })
  } catch (e) {
    // eslint-disable-next-line no-console
    console.debug('[detect] POST /detect network failure', e)
    throw { message: 'Could not reach the backend. Is it running on port 8000?' } as ApiError
  }

  // eslint-disable-next-line no-console
  console.debug('[detect] POST /detect status', res.status, res.statusText)
  if (!res.ok) {
    const err = await parseError(res)
    // eslint-disable-next-line no-console
    console.debug('[detect] /detect error response', err)
    throw err
  }
  const data = (await res.json()) as DetectionResponse
  // eslint-disable-next-line no-console
  console.debug('[detect] /detect json ok, count=', data.count, 'detections=', data.detections?.length)
  return data
}

// Confidence and NMS are session-local UI settings that are sent with every /detect
// request. They are held module-level so the values read at request-creation time are
// always the current slider values, without threading props through the detection loops.
const DEFAULT_CONFIDENCE = 0.25
const DEFAULT_NMS = 0.45
let confidenceValue: number = DEFAULT_CONFIDENCE
let nmsValue: number = DEFAULT_NMS

export function getConfidence(): number {
  return confidenceValue
}

export function setConfidence(value: number): void {
  confidenceValue = value
}

export function getNms(): number {
  return nmsValue
}

export function setNms(value: number): void {
  nmsValue = value
}

function buildDetectionForm(file: File | Blob, name: string): FormData {
  const form = new FormData()
  form.append('file', file, name)
  form.append('confidence', String(confidenceValue))
  form.append('nms', String(nmsValue))
  return form
}

export async function detectImage(file: File): Promise<DetectionResponse> {
  return runDetection(buildDetectionForm(file, file.name))
}

export async function detectFrame(blob: Blob): Promise<DetectionResponse> {
  return runDetection(buildDetectionForm(blob, 'frame.jpg'))
}

export async function fetchHealth(): Promise<HealthResponse> {
  let res: Response
  try {
    res = await fetch('/health')
  } catch {
    throw { message: 'Backend unreachable' } as ApiError
  }
  if (!res.ok) {
    throw await parseError(res)
  }
  return (await res.json()) as HealthResponse
}

async function requestJson(path: string, init?: RequestInit): Promise<Response> {
  let res: Response
  try {
    res = await fetch(path, init)
  } catch {
    throw { message: 'Could not reach the backend. Is it running?' } as ApiError
  }
  if (!res.ok) {
    throw await parseError(res)
  }
  return res
}

export async function createPhoneSession(): Promise<PhoneSession> {
  const res = await requestJson('/phone/sessions', { method: 'POST' })
  return (await res.json()) as PhoneSession
}

export async function fetchPhoneSession(sessionId: string): Promise<SessionStatus> {
  const res = await requestJson(`/phone/sessions/${sessionId}`)
  return (await res.json()) as SessionStatus
}

export async function deletePhoneSession(sessionId: string): Promise<void> {
  await requestJson(`/phone/sessions/${sessionId}`, { method: 'DELETE' })
}

export function phoneWsUrl(sessionId: string, role: 'controller' | 'phone'): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/phone/ws/${sessionId}?role=${role}`
}

export function resolvePhoneBase(): string {
  const configured = (import.meta.env.VITE_PUBLIC_URL as string | undefined)?.trim()
  if (configured) return configured.replace(/\/$/, '')
  return window.location.origin
}

export interface ModelInfo {
  model: string
  state: string
  loads: number
  available: string[]
}

export async function fetchModel(): Promise<ModelInfo> {
  const res = await requestJson('/model')
  return (await res.json()) as ModelInfo
}

export async function selectModel(model: string): Promise<ModelInfo> {
  const res = await requestJson('/model', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model }),
  })
  return (await res.json()) as ModelInfo
}
