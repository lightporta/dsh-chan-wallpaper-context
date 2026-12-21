declare module '*.css' {
  const text: string
  export default text
}
declare module '*.svg' {
  const text: string
  export default text
}

declare const __DSC_WALLS__: Record<`home-${'girl' | 'child'}-${'dark' | 'light'}`, string>
declare function __DSC_ASSET__(path: string): string
