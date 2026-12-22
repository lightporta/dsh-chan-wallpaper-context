declare const process: {
  platform: string
  env: Record<string, string | undefined>
  pid: number
}

declare module 'node:child_process' {
  export function spawn(command: string, args?: readonly string[], options?: {
    env?: Record<string, string | undefined>
    detached?: boolean
    stdio?: 'ignore' | 'inherit' | 'pipe'
  }): {
    on(event: string, callback: (...args: unknown[]) => void): void
    kill(signal?: string): boolean
  }
}

declare module 'node:fs' {
  export function existsSync(path: string): boolean
  export function mkdirSync(path: string, options?: { recursive?: boolean }): void
  export function readFileSync(path: string, encoding: 'utf8'): string
  export function writeFileSync(path: string, data: string): void
}

declare module 'node:http' {
  export interface IncomingMessage { url?: string; method?: string }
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
}

declare module 'node:path' {
  export function dirname(path: string): string
  export function join(...paths: string[]): string
  export function resolve(...paths: string[]): string
}

declare module 'node:url' {
  export function fileURLToPath(url: string | URL): string
}
