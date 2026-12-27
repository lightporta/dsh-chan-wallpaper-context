declare const process: {
  platform: string
  arch: string
  execPath: string
  env: Record<string, string | undefined>
  pid: number
  versions?: Record<string, string | undefined>
}

declare module 'node:child_process' {
  export function spawn(command: string, args?: readonly string[], options?: {
    cwd?: string
    env?: Record<string, string | undefined>
    detached?: boolean
    windowsHide?: boolean
    shell?: boolean
    stdio?: 'ignore' | 'inherit' | 'pipe'
  }): {
    on(event: string, callback: (...args: unknown[]) => void): void
    kill(signal?: string): boolean
    unref?(): void
  }
}

declare module 'node:fs' {
  export function existsSync(path: string): boolean
  export function mkdirSync(path: string, options?: { recursive?: boolean }): void
  export function readFileSync(path: string, encoding: 'utf8'): string
  export function writeFileSync(path: string, data: string): void
  export function chmodSync(path: string, mode: number): void
  export function renameSync(oldPath: string, newPath: string): void
  export function rmSync(path: string, options?: { recursive?: boolean; force?: boolean }): void
  export function statSync(path: string): { isFile(): boolean; size: number }
  export function createWriteStream(path: string): {
    on(event: string, callback: (...args: any[]) => void): void
    close(callback?: () => void): void
  }
}

declare module 'node:http' {
  export interface IncomingMessage {
    url?: string
    method?: string
    statusCode?: number
    headers: Record<string, string | string[] | undefined>
    pipe(dest: any): any
    resume(): void
  }
  export interface ServerResponse {
    writeHead(status: number, headers?: Record<string, string>): void
    end(body?: string): void
  }
  export interface Server {
    on(event: 'error', callback: (error: unknown) => void): void
    listen(port: number, host: string, callback: () => void): void
    close(callback?: () => void): void
  }
  export function createServer(handler: (req: IncomingMessage, res: ServerResponse) => void): Server
  export function get(url: string, callback: (res: IncomingMessage) => void): {
    on(event: string, callback: (err?: unknown) => void): void
    destroy(err?: unknown): void
  }
}

declare module 'node:https' {
  import type { IncomingMessage } from 'node:http'
  export function get(url: string, options: { headers?: Record<string, string>; timeout?: number }, callback: (res: IncomingMessage) => void): {
    on(event: string, callback: (err?: unknown) => void): void
    destroy(err?: unknown): void
  }
}

declare module 'node:os' {
  export function homedir(): string
}

declare module 'node:path' {
  export const delimiter: string
  export function dirname(path: string): string
  export function join(...paths: string[]): string
  export function resolve(...paths: string[]): string
}

declare module 'node:url' {
  export function fileURLToPath(url: string | URL): string
}
