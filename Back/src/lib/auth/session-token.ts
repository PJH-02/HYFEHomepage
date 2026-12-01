import { createHmac, timingSafeEqual } from "node:crypto";

const VERSION = "demo-v1";
const DEFAULT_TTL_MS = 8 * 60 * 60 * 1000;

function secret(): string {
  const value=process.env.AUTH_SECRET?.trim();
  if(process.env.NODE_ENV==="production"&&(!value||["local-demo-session-secret","local-demo-change-me","demo"].includes(value)))throw new Error("AUTH_SECRET must be configured in production");
  return value ?? "local-demo-session-secret";
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function createSessionToken(userId: string, expiresAtMs = Date.now() + DEFAULT_TTL_MS, sessionVersion?: number): string {
  const version=sessionVersion===undefined?VERSION:"demo-v2";
  const payload = sessionVersion===undefined?`${VERSION}:${encodeURIComponent(userId)}:${expiresAtMs}`:`${version}:${encodeURIComponent(userId)}:${expiresAtMs}:${sessionVersion}`;
  return `${payload}:${sign(payload)}`;
}

export function verifySessionToken(token: string, nowMs = Date.now()): string | null {
  const parts=token.split(":");
  const [version, encodedUserId, expiresAt] = parts;
  const isLegacy=version===VERSION&&parts.length===4;
  const isVersioned=version==="demo-v2"&&parts.length===5&&/^\d+$/.test(parts[3]??"");
  if ((!isLegacy&&!isVersioned)||!encodedUserId||!expiresAt) return null;
  const expiresAtMs = Number(expiresAt);
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= nowMs) return null;
  const payload=parts.slice(0,-1).join(":");
  if (!safeEqual(sign(payload), parts[parts.length-1])) return null;
  try{return decodeURIComponent(encodedUserId);}catch{return null;}
}

export function sessionTokenVersion(token:string):number|null {
  const parts=token.split(":");
  if(parts[0]==="demo-v1"&&parts.length===4)return 0;
  if(parts[0]==="demo-v2"&&parts.length===5&&/^\d+$/.test(parts[3]??""))return Number(parts[3]);
  return null;
}

