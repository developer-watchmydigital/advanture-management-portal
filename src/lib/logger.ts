/**
 * Multi-tenant Structured Logger
 * Ensures workspace_id is always included in log outputs and background jobs.
 */
export interface LogContext {
  workspaceId?: string;
  userId?: string;
  action?: string;
  [key: string]: any;
}

export function createTenantLogger(defaultWorkspaceId?: string) {
  const formatMessage = (level: string, message: string, context?: LogContext) => {
    const wsId = context?.workspaceId || defaultWorkspaceId || 'global';
    const timestamp = new Date().toISOString();
    return JSON.stringify({
      timestamp,
      level,
      workspace_id: wsId,
      message,
      ...context,
    });
  };

  return {
    info(message: string, context?: LogContext) {
      console.log(formatMessage('INFO', message, context));
    },
    warn(message: string, context?: LogContext) {
      console.warn(formatMessage('WARN', message, context));
    },
    error(message: string, context?: LogContext) {
      console.error(formatMessage('ERROR', message, context));
    },
    debug(message: string, context?: LogContext) {
      if (process.env.NODE_ENV !== 'production') {
        console.debug(formatMessage('DEBUG', message, context));
      }
    },
    /**
     * Run a background job wrapped in tenant context
     */
    async runTenantJob<T>(jobName: string, workspaceId: string, jobFn: () => Promise<T>): Promise<T> {
      const startTime = Date.now();
      console.log(formatMessage('INFO', `Starting background job: ${jobName}`, { workspaceId }));
      try {
        const result = await jobFn();
        const duration = Date.now() - startTime;
        console.log(formatMessage('INFO', `Completed background job: ${jobName} in ${duration}ms`, { workspaceId, duration }));
        return result;
      } catch (err: any) {
        console.error(formatMessage('ERROR', `Failed background job: ${jobName}: ${err.message}`, { workspaceId, error: err }));
        throw err;
      }
    },
  };
}

export const logger = createTenantLogger();
