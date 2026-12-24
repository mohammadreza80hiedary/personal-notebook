import type { CanvasImage, WorkspaceData } from '../types';

const CACHE_KEY = 'mohammadreza_planner_cache_v2';

// Held strictly in JS memory — never persisted to localStorage/sessionStorage
let authToken: string | null = null;
const imageBlobCache = new Map<string, string>();

export function setAuthToken(token: string | null): void {
  authToken = token;
  if (!token) {
    for (const url of imageBlobCache.values()) {
      URL.revokeObjectURL(url);
    }
    imageBlobCache.clear();
  }
}

export function getAuthToken(): string | null {
  return authToken;
}

export function saveLocalCache(data: WorkspaceData): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors
  }
}

export function loadLocalCache(): WorkspaceData | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as WorkspaceData;
  } catch {
    return null;
  }
}

export function clearLocalCache(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // Ignore
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string> | undefined),
  };

  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    const errMsg =
      json && typeof json === 'object' && 'error' in json && typeof (json as { error: unknown }).error === 'string'
        ? (json as { error: string }).error
        : 'خطا در برقراری ارتباط با سرور';
    throw new ApiError(errMsg, res.status);
  }

  return json as T;
}

export async function fetchAuthenticatedImageUrl(filename: string): Promise<string | null> {
  const cached = imageBlobCache.get(filename);
  if (cached) return cached;
  if (!authToken) return null;
  try {
    const res = await fetch(`/api/uploads/${encodeURIComponent(filename)}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    imageBlobCache.set(filename, objectUrl);
    return objectUrl;
  } catch {
    return null;
  }
}

export const api = {
  // Auth
  getAuthStatus: () =>
    request<{ isPinConfigured: boolean; isEnvManaged: boolean }>('/api/auth/status'),
  setupPin: (pin: string) =>
    request<{ token: string }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),
  loginPin: (pin: string) =>
    request<{ token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  changePin: (currentPin: string, newPin: string) =>
    request<{ ok: boolean }>('/api/auth/change-pin', {
      method: 'POST',
      body: JSON.stringify({ currentPin, newPin }),
    }),

  // Workspace
  getWorkspace: async (): Promise<WorkspaceData> => {
    const data = await request<WorkspaceData>('/api/workspace');
    saveLocalCache(data);
    return data;
  },

  updateSettings: (patch: Partial<WorkspaceData['settings']>) =>
    request<WorkspaceData['settings']>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  // Categories
  createCategory: (name: string, color: string) =>
    request('/api/categories', {
      method: 'POST',
      body: JSON.stringify({ name, color }),
    }),
  updateCategory: (id: string, patch: { name?: string; color?: string }) =>
    request(`/api/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteCategory: (id: string) =>
    request(`/api/categories/${id}`, { method: 'DELETE' }),

  // Goals
  createGoal: (payload: {
    title: string;
    description: string;
    horizon: '6m' | '1y' | '1.5y';
    deadlineJ: string;
    categoryId: string | null;
    subtasks: string[];
  }) =>
    request<{ id: string }>('/api/goals', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateGoal: (
    id: string,
    patch: {
      title?: string;
      description?: string;
      horizon?: '6m' | '1y' | '1.5y';
      deadlineJ?: string;
      categoryId?: string | null;
    }
  ) =>
    request(`/api/goals/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteGoal: (id: string) => request(`/api/goals/${id}`, { method: 'DELETE' }),
  addGoalSubtask: (goalId: string, title: string) =>
    request<{ id: string }>(`/api/goals/${goalId}/subtasks`, {
      method: 'POST',
      body: JSON.stringify({ title }),
    }),
  updateSubtask: (id: string, patch: { done?: boolean; title?: string }) =>
    request(`/api/subtasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteSubtask: (id: string) => request(`/api/subtasks/${id}`, { method: 'DELETE' }),

  // Tasks
  createTask: (payload: {
    title: string;
    notes?: string;
    dueDateJ?: string | null;
    dueTime?: string | null;
    priority?: 'high' | 'medium' | 'normal';
    categoryId?: string | null;
    peopleTags?: string[];
    isFocus?: boolean;
  }) =>
    request<{ id: string }>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTask: (
    id: string,
    patch: {
      title?: string;
      notes?: string;
      dueDateJ?: string | null;
      dueTime?: string | null;
      priority?: 'high' | 'medium' | 'normal';
      categoryId?: string | null;
      done?: boolean;
      completedAtJ?: string | null;
      peopleTags?: string[];
      isFocus?: boolean;
    }
  ) =>
    request(`/api/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteTask: (id: string) => request(`/api/tasks/${id}`, { method: 'DELETE' }),

  // Day Notes
  saveDayNote: (dateJ: string, content: string) =>
    request(`/api/day-notes/${dateJ}`, {
      method: 'PUT',
      body: JSON.stringify({ content }),
    }),

  // Routines
  createRoutine: (title: string, timeHint: string, categoryId: string | null) =>
    request<{ id: string }>('/api/routines', {
      method: 'POST',
      body: JSON.stringify({ title, timeHint, categoryId }),
    }),
  toggleRoutine: (id: string, dateJ: string) =>
    request<{ completed: boolean }>(`/api/routines/${id}/toggle`, {
      method: 'POST',
      body: JSON.stringify({ dateJ }),
    }),
  deleteRoutine: (id: string) => request(`/api/routines/${id}`, { method: 'DELETE' }),

  // Meetings
  createMeeting: (payload: {
    title: string;
    dateJ: string;
    timeStr: string;
    location: string;
    peopleTags: string[];
    notes: string;
  }) =>
    request<{ id: string }>('/api/meetings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateMeeting: (
    id: string,
    patch: {
      title?: string;
      dateJ?: string;
      timeStr?: string;
      location?: string;
      peopleTags?: string[];
      notes?: string;
      done?: boolean;
    }
  ) =>
    request(`/api/meetings/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteMeeting: (id: string) => request(`/api/meetings/${id}`, { method: 'DELETE' }),

  // Trips
  createTrip: (payload: {
    title: string;
    destination: string;
    departureDateJ: string;
    prepDeadlineJ: string;
    templateType: string;
    notes: string;
    items: string[];
  }) =>
    request<{ id: string }>('/api/trips', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteTrip: (id: string) => request(`/api/trips/${id}`, { method: 'DELETE' }),
  addTripItem: (tripId: string, title: string) =>
    request<{ id: string }>(`/api/trips/${tripId}/items`, {
      method: 'POST',
      body: JSON.stringify({ title }),
    }),
  toggleTripItem: (id: string, done: boolean) =>
    request(`/api/trip-items/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ done }),
    }),
  deleteTripItem: (id: string) => request(`/api/trip-items/${id}`, { method: 'DELETE' }),

  // Workouts
  createWorkout: (payload: {
    title: string;
    workoutType: string;
    durationMin: number;
    weekdays: number[];
    preferredTime: string;
    notes: string;
  }) =>
    request<{ id: string }>('/api/workouts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  toggleWorkout: (id: string, dateJ: string) =>
    request<{ completed: boolean }>(`/api/workouts/${id}/toggle`, {
      method: 'POST',
      body: JSON.stringify({ dateJ }),
    }),
  deleteWorkout: (id: string) => request(`/api/workouts/${id}`, { method: 'DELETE' }),

  // Sticky Notes
  createStickyNote: (payload: {
    content: string;
    color: string;
    pinned?: boolean;
    posX?: number;
    posY?: number;
  }) =>
    request<{ id: string }>('/api/sticky-notes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateStickyNote: (
    id: string,
    patch: {
      content?: string;
      color?: string;
      pinned?: boolean;
      posX?: number;
      posY?: number;
    }
  ) =>
    request(`/api/sticky-notes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteStickyNote: (id: string) => request(`/api/sticky-notes/${id}`, { method: 'DELETE' }),

  // Canvas Images & Screenshots
  uploadCanvasImage: (
    file: File | Blob,
    meta: { posX: number; posY: number; width?: number; height?: number; caption?: string }
  ) => {
    const fd = new FormData();
    fd.append('image', file);
    fd.append('posX', String(Math.round(meta.posX)));
    fd.append('posY', String(Math.round(meta.posY)));
    if (meta.width) fd.append('width', String(Math.round(meta.width)));
    if (meta.height) fd.append('height', String(Math.round(meta.height)));
    if (meta.caption) fd.append('caption', meta.caption);
    return request<CanvasImage>('/api/canvas-images', {
      method: 'POST',
      body: fd,
    });
  },
  updateCanvasImage: (
    id: string,
    patch: {
      caption?: string;
      posX?: number;
      posY?: number;
      width?: number;
      height?: number;
      pinned?: boolean;
    }
  ) =>
    request(`/api/canvas-images/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteCanvasImage: (id: string) =>
    request(`/api/canvas-images/${id}`, { method: 'DELETE' }),

  // Backup
  exportBackup: () =>
    request<{ version: number; exportedAt: string; workspace: WorkspaceData }>(
      '/api/backup/export'
    ),
  importBackup: (payload: unknown) =>
    request<WorkspaceData>('/api/backup/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
