import { invoke } from '@tauri-apps/api/core';

function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    '__TAURI_INTERNALS__' in (window as unknown as Record<string, unknown>)
  );
}

export async function reportLauncherOpen(
  authMode: 'discord' | 'guest',
): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke('report_launcher_open', { authMode });
  } catch {
    // Never disrupt launcher startup.
  }
}

export async function reportTelemetryError(category: string): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke('report_telemetry_error', { category });
  } catch {
    // Never disrupt error handling.
  }
}
