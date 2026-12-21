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
}

declare module 'node:path' {
  export function dirname(path: string): string
  export function join(...paths: string[]): string
  export function resolve(...paths: string[]): string
}

declare module 'node:url' {
  export function fileURLToPath(url: string | URL): string
}
