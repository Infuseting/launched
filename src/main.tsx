import './assets/tailwind.css';
import './assets/style.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LauncherController } from './app/launcher-controller';
import { createLogger, installGlobalLogBridge } from './services/logger';
import { state } from './state';

installGlobalLogBridge();
const log = createLogger('main');

window.addEventListener('error', (event) => {
  log.error(
    `Uncaught window error at ${event.filename || 'unknown'}:${event.lineno}:${event.colno}: ${event.message}`,
    event.error,
  );
});

window.addEventListener('unhandledrejection', (event) => {
  log.error('Unhandled promise rejection', event.reason);
});

log.info('Frontend bootstrap starting');

function renderFatalError(root: ReactDOM.Root, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);

  root.render(
    <div className="min-h-screen bg-neutral-950 flex items-center justify-center p-8 text-white">
      <div className="max-w-md w-full rounded-2xl border border-red-500/25 bg-neutral-900 p-6 text-center space-y-2">
        <h2 className="text-lg font-bold text-red-400">
          Impossible de charger les sessions
        </h2>
        <p className="text-sm text-white/75 break-words">{message}</p>
      </div>
    </div>,
  );
}

const appElement = document.getElementById('app');
if (!appElement) {
  throw new Error('Root element #app not found');
}

const controller = new LauncherController();
const root = ReactDOM.createRoot(appElement);

root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <App handlers={controller.getHandlers()} />
      </MotionConfig>
    </ErrorBoundary>
  </React.StrictMode>,
);

declare global {
  interface Window {
    launcherState?: typeof state;
    testUpdateModal?: (isInstalling?: boolean) => void;
    testCrackModal?: () => void;
    testDeviceCodeModal?: () => void;
  }
}

if (import.meta.env.DEV) {
  window.launcherState = state;

  window.testUpdateModal = (isInstalling = false) => {
    state.updateManifest = {
      version: '1.5.0',
      body: '## Nouveautés\n- Refonte complète du design de la mise à jour\n- Nouvelle jauge de progression technique\n- Amélioration de la fluidité et des animations\n\n## Correctifs\n- Correction des styles résiduels\n- Optimisation du chargement des sessions',
    };
    state.dismissedUpdateVersion = null;
    state.isInstallingUpdate = isInstalling;
    state.updateInstallProgress = isInstalling ? 45 : 0;
  };

  window.testCrackModal = () => {
    state.crackModalOpen = true;
    state.crackModalDefaultPseudo = 'Steve';
  };

  window.testDeviceCodeModal = () => {
    state.microsoftAuth = {
      isOpen: true,
      mode: 'device_code',
      isBusy: true,
      isSwitchingMode: false,
      authUrl: null,
      deviceCode: {
        user_code: 'WD7K-9P2M',
        verification_uri: 'https://microsoft.com/link',
      },
      errorMessage: null,
    };
  };
}

controller
  .initialize()
  .then(() => {
    log.info('Frontend controller initialization completed');
  })
  .catch((error) => {
    log.error('Failed to initialize launcher', error);
    renderFatalError(root, error);
  });
