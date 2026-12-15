import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { beforeEach, test } from 'node:test';
import ts from 'typescript';

const virtual = (source) =>
  `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;

const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
};

const turn = () => new Promise((resolve) => setImmediate(resolve));

const fixture = {
  state: {},
  listeners: new Map(),
  loginMicrosoftCalls: [],
  pendingMicrosoftLogins: [],
  currentMicrosoftAttempt: null,
  cancelMicrosoftCalls: 0,
  storedAuth: null,
  allAccounts: [],
  pendingDiscordLogin: [],
  currentDiscordAttempt: null,
  cancelDiscordCalls: 0,
  optionalFilesError: null,
};

globalThis.__authFlowsTest = fixture;
globalThis.document = { addEventListener: () => {} };

const modules = {
  '@tauri-apps/api/event': `
    const f = globalThis.__authFlowsTest;
    export const listen = async (name, cb) => {
      f.listeners.set(name, cb);
      return () => {
        if (f.listeners.get(name) === cb) f.listeners.delete(name);
      };
    };
  `,
  '../state':
    'export const state = globalThis.__authFlowsTest.state; export const unwrapState = (v) => structuredClone(v);',
  '../services/logger':
    'export const formatError = (e) => (e instanceof Error ? e.message : String(e)); export const createLogger = () => ({ debug: () => {}, info: () => {}, warn: () => {}, error: () => {} });',
  '../services/auth': `
    const f = globalThis.__authFlowsTest;
    export const getDiscordAuth = async () => null;
    export const continueWithoutDiscord = async () => {};
    export const loginDiscord = async () => {
      const next = f.pendingDiscordLogin.shift();
      f.currentDiscordAttempt = next;
      return next.promise;
    };
    export const cancelDiscordLogin = async () => {
      f.cancelDiscordCalls++;
      if (f.currentDiscordAttempt) {
        f.currentDiscordAttempt.reject(new Error('Connexion annulée.'));
      }
    };
    export const logoutDiscord = async () => {};
    export const getAuth = async () => f.storedAuth;
    export const getAllAccounts = async () => structuredClone(f.allAccounts);
    export const loginMicrosoft = async (mode) => {
      f.loginMicrosoftCalls.push(mode);
      const next = f.pendingMicrosoftLogins.shift();
      f.currentMicrosoftAttempt = next;
      return next.promise;
    };
    export const cancelMicrosoftLogin = async () => {
      f.cancelMicrosoftCalls++;
      if (f.currentMicrosoftAttempt) {
        f.currentMicrosoftAttempt.reject(new Error('Connexion annulée.'));
      }
    };
    export const setActiveAccount = async () => {};
    export const removeAccount = async () => {};
    export const logout = async () => {};
    export const refreshActiveToken = async () => null;
  `,
  '../services/sessions': `
    const f = globalThis.__authFlowsTest;
    export const getSessions = async () => [];
    export const getActiveSessionName = async () => null;
    export const getDeepLinkUrl = async () => null;
    export const extractSessionSlugFromDeepLink = () => null;
    export const setActiveSession = async () => {};
    export const fetchJson = async () => ({ background: '', links: [] });
    export const getSessionOptionalFiles = async () => {
      if (f.optionalFilesError) throw f.optionalFilesError;
      return [];
    };
    export const setSessionOptionalFiles = async () => {};
    export const syncSession = async () => {};
    export const launchGame = async () => {};
    export const deleteSession = async () => {};
  `,
  '../services/settings':
    'export const getSettings = async () => ({}); export const saveSettingsInternal = async () => {}; export const getSystemRam = async () => 8192;',
  '../services/status':
    'export const pingService = async () => true; export const fetchServerStatus = async () => ({ online: true });',
  '../services/telemetry': 'export const reportLauncherOpen = async () => {};',
  '../services/updater':
    'export const appVersion = async () => "1.0.0"; export const checkForAppUpdates = async () => null; export const relaunchApp = async () => {};',
};

let code = ts.transpileModule(
  await readFile(
    new URL('../src/app/launcher-controller.ts', import.meta.url),
    'utf8',
  ),
  {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  },
).outputText;

for (const [specifier, source] of Object.entries(modules)) {
  code = code.replaceAll(`from '${specifier}'`, `from '${virtual(source)}'`);
}

const { LauncherController } = await import(virtual(code));
const controller = new LauncherController();
const handlers = controller.getHandlers();

beforeEach(() => {
  Object.assign(fixture.state, {
    discordUser: { discordId: 'd1', username: 'Player', avatar: null },
    discordSkipped: false,
    discordChecking: false,
    discordBusy: false,
    discordLoginUrl: null,
    discordModalOpen: false,
    discordError: null,
    sessionsLoading: false,
    sessionsError: null,
    sessionLinkError: null,
    activeSessionIndex: 0,
    globalSessions: [
      {
        name: 'Survival',
        minecraft: '1.21.4',
        syncDir: 'survival',
        syncUrl: 'https://launcher.test/survival',
        welcome: '',
        jvmArg: '',
        credits: '',
        isDefault: true,
      },
    ],
    currentSettings: {
      gameResolution: '400x300',
      activeAccountUuid: null,
      sessions: { Survival: { optionalFilesConfigured: true } },
      defaultSettings: {
        minRam: 1024,
        maxRam: 4096,
        jvmArgs: '',
        wrapperCommand: '',
        showLogs: false,
      },
    },
    authCache: null,
    allAccounts: [],
    microsoftAuth: {
      isOpen: false,
      mode: 'pkce',
      isBusy: false,
      isSwitchingMode: false,
      authUrl: null,
      deviceCode: null,
      errorMessage: null,
    },
    isSettingsOpen: false,
    isServerSelectOpen: false,
    deletingSessionName: null,
    isSyncing: false,
    isPreparingLaunch: false,
    optionalModsModalOpen: false,
    noticeDialog: null,
  });
  fixture.listeners.clear();
  fixture.loginMicrosoftCalls = [];
  fixture.pendingMicrosoftLogins = [];
  fixture.currentMicrosoftAttempt = null;
  fixture.cancelMicrosoftCalls = 0;
  fixture.storedAuth = null;
  fixture.allAccounts = [];
  fixture.pendingDiscordLogin = [];
  fixture.currentDiscordAttempt = null;
  fixture.cancelDiscordCalls = 0;
  fixture.optionalFilesError = null;
});

test('PKCE switches to Device Code after cancelling the prior attempt and ignores stale events', async () => {
  const pkceAttempt = deferred();
  const deviceAttempt = deferred();
  fixture.pendingMicrosoftLogins.push(pkceAttempt, deviceAttempt);

  const loginPromise = handlers.handleLoginAdd();
  await turn();

  assert.equal(fixture.state.microsoftAuth.isOpen, true);
  assert.equal(fixture.state.microsoftAuth.mode, 'pkce');
  assert.deepEqual(fixture.loginMicrosoftCalls, ['pkce']);

  const emitPkce = fixture.listeners.get('ms-auth-pkce');
  emitPkce({ payload: { url: 'https://login.test/pkce' } });
  assert.equal(fixture.state.microsoftAuth.authUrl, 'https://login.test/pkce');

  // Initiate mode switch: must cancel active PKCE before invoking device_code.
  const switchPromise = handlers.handleMicrosoftAuthSwitchMode('device_code');
  assert.equal(fixture.state.microsoftAuth.isSwitchingMode, true);
  assert.equal(fixture.cancelMicrosoftCalls, 1);

  // Late PKCE event after revision bump must be ignored.
  emitPkce({ payload: { url: 'https://login.test/stale' } });
  assert.equal(fixture.state.microsoftAuth.authUrl, 'https://login.test/pkce');

  await switchPromise;
  await turn();

  assert.deepEqual(fixture.loginMicrosoftCalls, ['pkce', 'device_code']);
  assert.equal(fixture.state.microsoftAuth.mode, 'device_code');
  assert.equal(fixture.state.microsoftAuth.isSwitchingMode, false);

  const emitCode = fixture.listeners.get('ms-device-code');
  emitCode({
    payload: {
      user_code: 'ABCD-EFGH',
      verification_uri: 'https://microsoft.com/link',
    },
  });
  assert.equal(fixture.state.microsoftAuth.deviceCode.user_code, 'ABCD-EFGH');

  const account = { uuid: 'uuid-1', name: 'Steve', access_token: 'mc-tok' };
  fixture.allAccounts = [account];
  deviceAttempt.resolve(account);
  await loginPromise;

  assert.equal(fixture.state.microsoftAuth.isOpen, false);
  assert.deepEqual(fixture.state.authCache, account);
  assert.deepEqual(fixture.state.allAccounts, [account]);
  assert.equal(fixture.state.noticeDialog, null);
});

test('cancelling Microsoft login suppresses error NoticeModal', async () => {
  const pkceAttempt = deferred();
  fixture.pendingMicrosoftLogins.push(pkceAttempt);

  const loginPromise = handlers.handleLoginAdd();
  await turn();

  handlers.handleMicrosoftAuthClose();
  assert.equal(fixture.state.microsoftAuth.isOpen, false);
  assert.equal(fixture.cancelMicrosoftCalls, 1);

  await loginPromise;

  assert.equal(fixture.state.noticeDialog, null);
  assert.equal(fixture.state.microsoftAuth.isOpen, false);
});

test('expired-account launch error triggers accented match and opens PKCE relogin modal', async () => {
  const account = { uuid: 'uuid-old', name: 'Alex', access_token: 'expired' };
  fixture.state.authCache = account;
  fixture.state.allAccounts = [account];

  const reloginAttempt = deferred();
  fixture.pendingMicrosoftLogins.push(reloginAttempt);
  fixture.optionalFilesError = new Error(
    'Session Minecraft expirée. Le compte a été supprimé, merci de vous reconnecter avec Microsoft.',
  );

  const launchPromise = handlers.syncAndLoad();
  await turn();
  await turn();

  assert.equal(fixture.state.authCache, null);
  assert.equal(fixture.state.microsoftAuth.isOpen, true);
  assert.equal(fixture.state.microsoftAuth.mode, 'pkce');

  const freshAccount = {
    uuid: 'uuid-new',
    name: 'Alex',
    access_token: 'fresh',
  };
  fixture.allAccounts = [freshAccount];
  reloginAttempt.resolve(freshAccount);
  await launchPromise;

  assert.deepEqual(fixture.state.authCache, freshAccount);
  assert.deepEqual(fixture.state.allAccounts, [freshAccount]);
  assert.equal(fixture.state.noticeDialog, null);
});

test('Discord login opens modal in main UI, tracks login URL, and keeps inline mode on welcome screen', async () => {
  // 1) Welcome screen (not skipped, no user, settings closed): inline, no modal
  fixture.state.discordUser = null;
  fixture.state.discordSkipped = false;
  const welcomeAttempt = deferred();
  fixture.pendingDiscordLogin.push(welcomeAttempt);

  const welcomePromise = handlers.handleDiscordLogin();
  await turn();
  assert.equal(fixture.state.discordModalOpen, false);
  assert.equal(fixture.state.discordBusy, true);
  fixture.listeners.get('discord-auth-url')({
    payload: {
      url: 'https://launched.test/api/auth/discord/login?1',
    },
  });
  assert.equal(
    fixture.state.discordLoginUrl,
    'https://launched.test/api/auth/discord/login?1',
  );
  welcomeAttempt.resolve({ discordId: 'd1', username: 'Player', avatar: null });
  await welcomePromise;
  assert.equal(fixture.state.discordLoginUrl, null);
  assert.equal(fixture.state.discordBusy, false);

  // 2) Main UI (AccountsTab inside Settings or guest banner): opens DiscordLoginModal & cancels cleanly
  fixture.state.discordUser = null;
  fixture.state.discordSkipped = true;
  const modalAttempt = deferred();
  fixture.pendingDiscordLogin.push(modalAttempt);

  const modalPromise = handlers.handleDiscordLogin();
  await turn();
  assert.equal(fixture.state.discordModalOpen, true);
  fixture.listeners.get('discord-auth-url')({
    payload: {
      url: 'https://launched.test/api/auth/discord/login?2',
    },
  });
  assert.equal(
    fixture.state.discordLoginUrl,
    'https://launched.test/api/auth/discord/login?2',
  );

  handlers.handleDiscordModalClose();
  assert.equal(fixture.cancelDiscordCalls, 1);
  assert.equal(fixture.state.discordModalOpen, false);
  assert.equal(fixture.state.discordLoginUrl, null);
  await modalPromise;
  assert.equal(fixture.state.discordError, null);
  assert.equal(fixture.state.discordBusy, false);
});

test('Microsoft auth error allows retry, mode switch, and clean close, and reopening after cancel starts fresh flow', async () => {
  const firstFail = deferred();
  const retryAttempt = deferred();
  const switchAttempt = deferred();
  fixture.pendingMicrosoftLogins.push(firstFail, retryAttempt, switchAttempt);

  const loginPromise = handlers.handleLoginAdd();
  await turn();

  firstFail.reject(new Error('Délai dépassé'));
  await turn();

  assert.equal(fixture.state.microsoftAuth.isOpen, true);
  assert.equal(fixture.state.microsoftAuth.isBusy, false);
  assert.equal(fixture.state.microsoftAuth.errorMessage, 'Délai dépassé');

  await handlers.handleMicrosoftAuthRetry();
  await turn();
  assert.equal(fixture.state.microsoftAuth.isBusy, true);
  assert.equal(fixture.state.microsoftAuth.errorMessage, null);
  assert.deepEqual(fixture.loginMicrosoftCalls, ['pkce', 'pkce']);

  retryAttempt.reject(new Error('Navigateur indisponible'));
  await turn();
  assert.equal(fixture.state.microsoftAuth.isBusy, false);
  assert.equal(
    fixture.state.microsoftAuth.errorMessage,
    'Navigateur indisponible',
  );

  await handlers.handleMicrosoftAuthSwitchMode('device_code');
  await turn();
  assert.equal(fixture.state.microsoftAuth.mode, 'device_code');
  assert.equal(fixture.state.microsoftAuth.isBusy, true);
  assert.deepEqual(fixture.loginMicrosoftCalls, [
    'pkce',
    'pkce',
    'device_code',
  ]);

  const okAccount = { uuid: 'uuid-ok', name: 'Steve', access_token: 'tok' };
  fixture.allAccounts = [okAccount];
  switchAttempt.resolve(okAccount);
  await loginPromise;
  assert.deepEqual(fixture.state.authCache, okAccount);

  // Immediate re-open while a cancelled attempt is still unwinding must start a fresh flow.
  const cancelled = deferred();
  const fresh = deferred();
  fixture.pendingMicrosoftLogins.push(cancelled, fresh);

  const firstCancelled = handlers.handleLoginAdd();
  await turn();
  handlers.handleMicrosoftAuthClose();
  // Immediately start a second login before `cancelled` resolves/rejects.
  const secondFresh = handlers.handleLoginAdd();
  await turn();
  await firstCancelled;
  await turn();
  assert.equal(fixture.state.microsoftAuth.isOpen, true);
  assert.equal(fixture.state.microsoftAuth.isBusy, true);
  fresh.resolve(okAccount);
  await secondFresh;
  assert.deepEqual(fixture.state.authCache, okAccount);
});
