export interface AuthResponse {
  uuid: string;
  name: string;
  access_token: string;
}

export interface DiscordUser {
  discordId: string;
  username: string;
  avatar: string | null;
}

export type MicrosoftAuthMode = 'pkce' | 'device_code';

export interface MicrosoftPkcePayload {
  url: string;
}

export interface DiscordAuthUrlPayload {
  url: string;
}

export interface DeviceCodePayload {
  user_code: string;
  verification_uri: string;
  message?: string;
}

export interface MicrosoftAuthUiState {
  isOpen: boolean;
  mode: MicrosoftAuthMode;
  isBusy: boolean;
  isSwitchingMode: boolean;
  authUrl: string | null;
  deviceCode: DeviceCodePayload | null;
  errorMessage: string | null;
}

export interface SyncProgress {
  current_file: string;
  files_done: number;
  total_files: number;
  percentage: number;
}

export interface MojangServiceStatus {
  auth: boolean;
  session: boolean;
  api: boolean;
}

export interface ServerPlayers {
  online: number;
  max: number;
}

export interface ServerStatus {
  online?: boolean;
  players?: ServerPlayers;
}

export type SettingsTabId = 'account' | 'skin' | 'general' | 'advanced';

export type UpdateDownloadEvent =
  | {
      event: 'Started';
      data: {
        contentLength?: number;
      };
    }
  | {
      event: 'Progress';
      data: {
        chunkLength: number;
      };
    }
  | {
      event: 'Finished';
    };

export interface UpdateManifest {
  version: string;
  body?: string;
}

export interface AssetMetadata {
  background: string | string[];
  logo?: string;
  icon?: string;
  links: { name: string; url: string; icon: string }[];
}

export interface SessionLink {
  name: string;
  url: string;
  icon: string;
}

export interface Session {
  name: string;
  slug?: string;
  minecraft: string;
  forge?: string;
  fabric?: string;
  neoforge?: string;
  syncDir: string;
  syncUrl: string;
  welcome: string;
  jvmArg: string;
  credits: string;
  assetsPath?: string;
  hostname?: string;
  isDefault: boolean;
  links?: SessionLink[];
  assetsData?: AssetMetadata;
  assetsLoadFailed?: boolean;
  crack?: boolean;
}

export interface SessionSettings {
  minRam: number;
  maxRam: number;
  jvmArgs: string;
  wrapperCommand: string;
  showLogs: boolean;
  enabledOptionalFiles?: string[];
  optionalFilesConfigured?: boolean;
}

export interface OptionalFileItem {
  destPath: string;
  name: string;
  folder: string;
  size: string;
  md5: string;
  isEnabled: boolean;
  isDownloaded: boolean;
  hasUpdate?: boolean;
  oldVersionPath?: string | null;
}

export interface AppSettings {
  gameResolution: string;
  activeAccountUuid: string | null;
  sessions: Record<string, SessionSettings>;
  defaultSettings: SessionSettings;
  lastCrackPseudo?: string;
  discordLoginSkipped?: boolean;
  telemetryEnabled?: boolean;
}

export interface LauncherStateModel {
  discordUser: DiscordUser | null;
  discordSkipped: boolean;
  discordChecking: boolean;
  discordBusy: boolean;
  discordLoginUrl: string | null;
  discordModalOpen: boolean;
  discordError: string | null;
  sessionsLoading: boolean;
  sessionsError: string | null;
  sessionLinkError: string | null;
  activeSessionIndex: number;
  globalSessions: Session[];
  currentSettings: AppSettings;
  authCache: AuthResponse | null;
  allAccounts: AuthResponse[];
  microsoftAuth: MicrosoftAuthUiState;
  isSettingsOpen: boolean;
  isServerSelectOpen: boolean;
  activeSettingsTab: SettingsTabId;
  maxSystemRam: number;
  isSyncing: boolean;
  isPreparingLaunch: boolean;
  deletingSessionName: string | null;
  syncProgress: SyncProgress;
  appVersion: string;
  mojangStatus: MojangServiceStatus;
  serverStatus: ServerStatus | null;
  isCheckingUpdate: boolean;
  updateManifest: UpdateManifest | null;
  isInstallingUpdate: boolean;
  updateInstallProgress: number;
  updateError: string | null;
  dismissedUpdateVersion: string | null;
  serverStatusInterval: ReturnType<typeof setInterval> | null;
  crackModalOpen: boolean;
  crackModalDefaultPseudo: string;
  optionalModsModalOpen: boolean;
  optionalModsModalSession: Session | null;
  optionalModsPrefetchedFiles: OptionalFileItem[] | null;
  optionalModsIsFirstSync: boolean;
  optionalModsHasUpdates: boolean;
  noticeDialog: NoticeDialogState | null;
}

export interface NoticeDialogState {
  title: string;
  message: string;
  variant?: 'error' | 'info' | 'warning';
  confirmLabel?: string;
  cancelLabel?: string;
}

export interface AppHandlers {
  handleDiscordLogin: () => Promise<void>;
  handleContinueWithoutDiscord: () => Promise<void>;
  handleDiscordLogout: () => Promise<void>;
  handleDiscordCancel: () => Promise<void>;
  handleDiscordModalClose: () => void;
  handleDiscordRestore: () => Promise<void>;
  handleRefreshSessions: () => Promise<void>;
  handleDismissSessionLink: () => void;
  syncAndLoad: () => Promise<void>;
  fetchAssetMetadata: (index: number) => Promise<void>;
  handleAccountSwap: (uuid: string) => Promise<void>;
  handleAccountRemove: (uuid: string) => Promise<void>;
  handleLoginAdd: () => Promise<void>;
  saveSettings: () => Promise<void>;
  handleCheckUpdate: () => Promise<void>;
  handleInstallUpdate: () => Promise<void>;
  handleDismissUpdatePrompt: () => void;
  handleTabChange: (tabId: SettingsTabId) => void;
  handleSettingsToggle: (show: boolean) => void;
  handleServerSelectToggle: (show: boolean) => void;
  handleMicrosoftAuthClose: () => void;
  handleMicrosoftAuthSwitchMode: (mode: MicrosoftAuthMode) => Promise<void>;
  handleMicrosoftAuthRetry: () => Promise<void>;
  handleSessionSelect: (index: number) => Promise<void>;
  handleDeleteSession: (session: Session) => Promise<void>;
  handleCrackModalResolve: (pseudo: string | null) => void;
  handleNoticeDialogResolve: (confirmed: boolean) => void;
  handleOpenOptionalMods: (session: Session, isFirstSync?: boolean) => void;
  handleCloseOptionalMods: () => void;
  handleSaveOptionalMods: (
    sessionName: string,
    enabledFiles: string[],
    allOptionalFiles?: string[],
  ) => Promise<void>;
}
