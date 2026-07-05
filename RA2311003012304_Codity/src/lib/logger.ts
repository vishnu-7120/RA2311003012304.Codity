/**
 * Structured JSON logger with correlation IDs.
 * NFR-O01: Structured JSON logging for all application events with correlation IDs.
 */
export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'FATAL';

export interface LogContext {
  [key: string]: unknown;
}

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  service: string;
  event?: string;
  correlation_id?: string;
  context?: LogContext;
  message: string;
}

const SERVICE_NAME = process.env.SERVICE_NAME || 'flowforge-api';
const MIN_LEVEL: LogLevel = (process.env.LOG_LEVEL as LogLevel) || 'INFO';
const LEVELS: Record<LogLevel, number> = {
  DEBUG: 10,
  INFO: 20,
  WARN: 30,
  ERROR: 40,
  FATAL: 50,
};

function shouldLog(level: LogLevel): boolean {
  return LEVELS[level] >= LEVELS[MIN_LEVEL];
}

function emit(level: LogLevel, message: string, context?: LogContext, event?: string, correlationId?: string): void {
  if (!shouldLog(level)) return;
  const entry: LogEntry = {
    timestamp: new Date().toISOString(),
    level,
    service: SERVICE_NAME,
    event,
    correlation_id: correlationId,
    context,
    message,
  };
  const line = JSON.stringify(entry);
  if (level === 'ERROR' || level === 'FATAL') {
    process.stderr.write(line + '\n');
  } else {
    process.stdout.write(line + '\n');
  }
}

export const logger = {
  debug: (msg: string, ctx?: LogContext, event?: string, cid?: string) => emit('DEBUG', msg, ctx, event, cid),
  info:  (msg: string, ctx?: LogContext, event?: string, cid?: string) => emit('INFO',  msg, ctx, event, cid),
  warn:  (msg: string, ctx?: LogContext, event?: string, cid?: string) => emit('WARN',  msg, ctx, event, cid),
  error: (msg: string, ctx?: LogContext, event?: string, cid?: string) => emit('ERROR', msg, ctx, event, cid),
  fatal: (msg: string, ctx?: LogContext, event?: string, cid?: string) => emit('FATAL', msg, ctx, event, cid),
};
