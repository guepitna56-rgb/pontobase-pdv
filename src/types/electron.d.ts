export type UpdateStatusType =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface UpdateStatusPayload {
  status: UpdateStatusType;
  version?: string;
  percent?: number;
  message?: string;
}

export interface DesktopDiagnostics {
  isDesktop: boolean;
  isPackaged: boolean;
  platform: string;
  appVersion: string;
  userDataPath: string;
  dbStoragePath: string;
  updateProvider: string;
  updateOwner: string;
  updateRepo: string;
  updateUrl: string;
}

export interface ElectronUpdaterApi {
  checkForUpdates: () => Promise<void>;
  downloadUpdate: () => Promise<void>;
  quitAndInstall: () => Promise<void>;
  getAppVersion: () => Promise<string>;
  onStatus: (callback: (payload: UpdateStatusPayload) => void) => () => void;
}

export interface NfseHttpRequest {
  apiUrl: string;
  authToken: string;
  path: string;
  method: 'GET' | 'POST';
  body?: unknown;
}

export interface NfseHttpResponse {
  ok: boolean;
  status: number;
  data: unknown;
  error?: string;
}

declare global {
  interface Window {
    electronApp?: {
      platform: string;
      isDesktop: boolean;
      getDiagnostics?: () => Promise<DesktopDiagnostics>;
      openDataFolder?: () => Promise<{ ok: boolean; path: string; error?: string }>;
    };
    electronUpdater?: ElectronUpdaterApi;
    electronNfse?: {
      request: (params: NfseHttpRequest) => Promise<NfseHttpResponse>;
      selectPfx?: () => Promise<{ canceled: boolean; path: string }>;
      testLocal?: (params: {
        pfxPath: string;
        pfxPassword: string;
        environment: 'homologation' | 'production';
      }) => Promise<{
        ok: boolean;
        subjectName?: string;
        cnpj?: string;
        validTo?: string;
        message: string;
      }>;
      emitLocal?: (params: Record<string, unknown>) => Promise<{
        ok: boolean;
        status: number;
        id: string;
        nfseNumber?: string;
        accessKey?: string;
        pdfUrl?: string;
        errors?: string[];
      }>;
      cancelLocal?: (params: Record<string, unknown>) => Promise<{
        ok: boolean;
        status: number;
        data: unknown;
      }>;
    };
  }
}
