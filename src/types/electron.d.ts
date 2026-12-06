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
    };
    electronUpdater?: ElectronUpdaterApi;
  }
}
