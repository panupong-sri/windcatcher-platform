import type {
  ApiError,
  WindResource,
  TurbinePreset,
  TurbinePresetDetail,
  WakeModelInfo,
  TurbineSelection,
  TurbineSpec,
  TurbineCurve,
  SimulateParams,
  SimulateResponse,
  FlowMapParams,
  FlowMapResponse,
  FlowVolumeParams,
  FlowVolumeResponse,
  TurbineSearch,
  TurbineSearchParams,
  SiteLimit,
  SiteLimitParams,
  SpacingParams,
  SpacingStudy,
  ImproveParams,
  ImproveRound,
  OptimizerCase,
  ModelCheck,
  LayoutPoint,
} from "./types";

/** On Vercel the API shares the site's address, under /api (see vercel.json). */
const DEFAULT_API = process.env.NODE_ENV === "production" ? "/api" : "http://localhost:8082";
export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || DEFAULT_API).replace(/\/$/, "");

class ApiClientError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiClientError";
  }
}

export const API_UNREACHABLE =
  "Can't reach the calculation server. Check your connection, wait a moment and try again.";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, init);
  } catch {
    throw new ApiClientError(API_UNREACHABLE);
  }
  // A proxy error page (e.g. after a timeout) is HTML, not JSON.
  const body = (await res.json().catch(() => null)) as T | ApiError | null;
  if (body === null) throw new ApiClientError(API_UNREACHABLE);
  if (!res.ok || (body as ApiError).error) {
    throw new ApiClientError((body as ApiError).error ?? `Request to ${path} failed`);
  }
  return body as T;
}

function get<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) search.set(key, String(value));
  const query = search.toString();
  return request<T>(query ? `${path}?${query}` : path);
}

function post<T>(path: string, payload: unknown, signal?: AbortSignal): Promise<T> {
  return request<T>(path, {
    signal,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

/** Loads the API, which takes a few seconds after a quiet spell, while the visitor is still choosing inputs. */
export function warmUpApi() {
  fetch(`${API_BASE_URL}/`).catch(() => undefined);
}

export function getWindResource(params: { lat: number; lon: number; hubHeightM: number; years?: number }): Promise<WindResource> {
  return get<WindResource>("/resource", {
    lat: params.lat,
    lon: params.lon,
    hub_height: params.hubHeightM,
    years: params.years ?? 3,
  });
}

export function listTurbinePresets(): Promise<TurbinePreset[]> {
  return get<TurbinePreset[]>("/turbines");
}

export function getTurbinePresetDetail(name: string): Promise<TurbinePresetDetail> {
  return get<TurbinePresetDetail>(`/turbines/${encodeURIComponent(name)}`);
}

export function listWakeModels(): Promise<WakeModelInfo[]> {
  return get<WakeModelInfo[]>("/wake-models");
}

export function previewCustomTurbine(selection: TurbineSelection): Promise<{ spec: TurbineSpec; curve: TurbineCurve }> {
  return post<{ spec: TurbineSpec; curve: TurbineCurve }>("/turbines/custom/preview", selection);
}

export function simulate(params: SimulateParams): Promise<SimulateResponse> {
  return post<SimulateResponse>("/simulate", params);
}

export function getFlowMap(params: FlowMapParams): Promise<FlowMapResponse> {
  return post<FlowMapResponse>("/flow-map", params);
}

export function getFlowVolume(params: FlowVolumeParams): Promise<FlowVolumeResponse> {
  return post<FlowVolumeResponse>("/flow-volume", params);
}

export function searchLayouts(params: TurbineSearchParams, signal?: AbortSignal): Promise<TurbineSearch> {
  return post<TurbineSearch>("/optimize/turbine", params, signal);
}

export function findSiteLimit(params: SiteLimitParams, signal?: AbortSignal): Promise<SiteLimit> {
  return post<SiteLimit>("/optimize/limit", params, signal);
}

export function studySpacing(params: SpacingParams, signal?: AbortSignal): Promise<SpacingStudy> {
  return post<SpacingStudy>("/optimize/spacing", params, signal);
}

export function improveLayout(params: ImproveParams, signal?: AbortSignal): Promise<ImproveRound> {
  return post<ImproveRound>("/optimize/improve", params, signal);
}

export function checkModels(params: OptimizerCase & { layout: LayoutPoint[] }, signal?: AbortSignal): Promise<ModelCheck> {
  return post<ModelCheck>("/optimize/check", params, signal);
}

/** The financial workbook as a file. */
export async function downloadFinances(payload: unknown): Promise<Blob> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}/export/financial`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  } catch {
    throw new ApiClientError(API_UNREACHABLE);
  }
  if (res.ok) return res.blob();
  const body = (await res.json().catch(() => null)) as ApiError | null;
  throw new ApiClientError(body?.error ?? API_UNREACHABLE);
}

export { ApiClientError };
