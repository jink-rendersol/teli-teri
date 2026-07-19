/* ============================================================
   개발용 타입체크 전용 ambient 선언 (런타임 무관, @types/node 미설치).
   Vercel Node 런타임이 제공하는 전역·모듈을 tsc --checkJs 용으로만 최소 선언.
   fetch/FormData/Blob/URL/AbortController 등은 tsconfig lib "DOM" 이 제공.
   ============================================================ */
declare var require: (id: string) => any;
declare var module: { exports: any };
declare var process: {
  env: { [key: string]: string | undefined };
  cwd(): string;
  argv: string[];
};
/** 런타임 Buffer 는 Uint8Array 확장 — Blob/fetch body 로 그대로 쓰이고 toString(encoding) 지원 */
interface Buffer extends Uint8Array { toString(encoding?: string): string; }
declare var Buffer: {
  from(input: string | ArrayBuffer | ArrayBufferView | ArrayLike<number>, encoding?: string): Buffer;
  concat(list: any[]): Buffer;
};
declare module 'fs' { const x: any; export = x; }
declare module 'path' { const x: any; export = x; }

/** 이 코드베이스에서 던지는 확장 에러(HTTP status·code 등을 붙임) */
type AppError = Error & { status?: number; code?: string; notion?: any };
