import type {
  ActivityResponse, ApprovePlanInput, ApprovePlanResponse, BoardResponse, CancelTaskInput, CreateNeedInput,
  GeneratePlanInput, NeedCommandResponse, PatchNeedInput, PlanView, PublicPersona, ReceiveStockInput,
  ReceiveStockResponse, ReceiveTaskInput, ResolveTaskInput, ShelterResponse, SignInResponse, TaskCommandResponse,
  TaskVersionInput, VolunteerTasksResponse,
} from '@grace/contracts';
import { apiFetch } from './client';

const post = <T>(path: string, token: string, body?: unknown) => apiFetch<T>(path, { method: 'POST', token, body });

export const getPersonas = () => apiFetch<PublicPersona[]>('/v1/session/personas');
export const signIn = (personaId: string) => apiFetch<SignInResponse>('/v1/session', { method: 'POST', body: { personaId } });

export const getBoard = (token: string) => apiFetch<BoardResponse>('/v1/board', { token });
export const getShelter = (token: string) => apiFetch<ShelterResponse>('/v1/shelter', { token });
export const getVolunteerTasks = (token: string) => apiFetch<VolunteerTasksResponse>('/v1/volunteer/tasks', { token });
export const getActivity = (token: string, limit = 50) =>
  apiFetch<ActivityResponse>(`/v1/activity?limit=${limit}`, { token });

export const receiveStock = (token: string, body: ReceiveStockInput) =>
  post<ReceiveStockResponse>('/v1/stock/receive', token, body);
export const createNeed = (token: string, body: CreateNeedInput) => post<NeedCommandResponse>('/v1/needs', token, body);
export const patchNeed = (token: string, needId: string, body: PatchNeedInput) =>
  apiFetch<NeedCommandResponse>(`/v1/needs/${encodeURIComponent(needId)}`, { method: 'PATCH', token, body });

export const generatePlan = (token: string, body: GeneratePlanInput = {}) => post<PlanView>('/v1/plans', token, body);
export const approvePlan = (token: string, planId: string, body: ApprovePlanInput) =>
  post<ApprovePlanResponse>(`/v1/plans/${encodeURIComponent(planId)}/approve`, token, body);

const taskPath = (taskId: string, action: string) => `/v1/tasks/${encodeURIComponent(taskId)}/${action}`;
export const claimTask = (token: string, id: string, body: TaskVersionInput) =>
  post<TaskCommandResponse>(taskPath(id, 'claim'), token, body);
export const pickupTask = (token: string, id: string, body: TaskVersionInput) =>
  post<TaskCommandResponse>(taskPath(id, 'pickup'), token, body);
export const receiveTask = (token: string, id: string, body: ReceiveTaskInput) =>
  post<TaskCommandResponse>(taskPath(id, 'receive'), token, body);
export const cancelTask = (token: string, id: string, body: CancelTaskInput) =>
  post<TaskCommandResponse>(taskPath(id, 'cancel'), token, body);
export const resolveTask = (token: string, id: string, body: ResolveTaskInput) =>
  post<TaskCommandResponse>(taskPath(id, 'resolve'), token, body);
