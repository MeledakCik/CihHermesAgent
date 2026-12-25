// The message of an error that came from the app's main process, without Electron's own prefix.
export const reason = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '') : fallback
