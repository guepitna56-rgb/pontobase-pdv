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

declare global {
  interface Window {
    electronApp?: {
      platform: string;
      isDesktop: boolean;
      getDiagnostics?: () => Promise<DesktopDiagnostics>;
      openDataFolder?: () => Promise<{ ok: boolean; path: string; error?: string }>;
    };
    electronUpdater?: ElectronUpdaterApi;
  }
}
