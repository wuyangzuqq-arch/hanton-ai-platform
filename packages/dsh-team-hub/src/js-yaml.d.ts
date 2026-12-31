declare module 'js-yaml' {
  export function dump(obj: unknown, opts?: { lineWidth?: number }): string;
  export function load(str: string): unknown;
}
