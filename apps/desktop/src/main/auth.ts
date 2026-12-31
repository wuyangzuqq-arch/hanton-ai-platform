import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { safeStorage } from 'electron';
import type { LoginResponse, UserProfile } from '@hanton/shared-types';

export interface StoredAuthState {
  hubUrl: string;
  refreshToken: string;
  deviceId: string;
  username: string;
}

export interface LiveSession {
  hubUrl: string;
  accessToken: string;
  refreshToken: string;
  deviceId: string;
  user: UserProfile;
}

const DEFAULT_HUB_URL = process.env.HANTON_DEFAULT_HUB_URL || 'http://89.117.19.78:18800';

export function getHantonHome(): string {
  return path.join(os.homedir(), '.hanton-ai');
}

function getSessionFilePath(): string {
  return path.join(getHantonHome(), 'session.bin');
}

function getOrCreateDeviceId(): string {
  const file = path.join(getHantonHome(), 'device-id.txt');
  fs.mkdirSync(getHantonHome(), { recursive: true });
  if (fs.existsSync(file)) {
    const existing = fs.readFileSync(file, 'utf8').trim();
    if (existing) return existing;
  }
  const id = `win-${crypto.randomBytes(12).toString('hex')}`;
  fs.writeFileSync(file, id, 'utf8');
  return id;
}

export function saveStoredAuth(state: StoredAuthState): void {
  fs.mkdirSync(getHantonHome(), { recursive: true });
  const raw = JSON.stringify(state);
  if (safeStorage.isEncryptionAvailable()) {
    fs.writeFileSync(getSessionFilePath(), safeStorage.encryptString(raw));
  } else {
    fs.writeFileSync(getSessionFilePath(), Buffer.from(raw, 'utf8'));
  }
}

export function loadStoredAuth(): StoredAuthState | null {
  const file = getSessionFilePath();
  if (!fs.existsSync(file)) return null;
  try {
    const buf = fs.readFileSync(file);
    const str = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(buf) : buf.toString('utf8');
    return JSON.parse(str) as StoredAuthState;
  } catch {
    return null;
  }
}

export function clearStoredAuth(): void {
  const file = getSessionFilePath();
  if (fs.existsSync(file)) fs.rmSync(file, { force: true });
}

export function getDefaultHubUrl(): string {
  return loadStoredAuth()?.hubUrl || DEFAULT_HUB_URL;
}

export async function loginWithPassword(
  hubUrl: string,
  username: string,
  password: string,
): Promise<LiveSession> {
  const cleanHub = hubUrl.trim().replace(/\/+$/, '');
  const deviceId = getOrCreateDeviceId();
  const res = await fetch(`${cleanHub}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: username.trim(),
      password,
      deviceId,
      deviceName: os.hostname() || 'Windows PC',
      platform: `${process.platform}-${process.arch}`,
    }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(err.message || `登录失败 (${res.status})`);
  }
  const data = (await res.json()) as LoginResponse;
  saveStoredAuth({
    hubUrl: cleanHub,
    refreshToken: data.refreshToken,
    deviceId,
    username: data.user.username,
  });
  return {
    hubUrl: cleanHub,
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    deviceId,
    user: data.user,
  };
}

export async function refreshLiveSession(stored: StoredAuthState): Promise<LiveSession> {
  const res = await fetch(`${stored.hubUrl}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: stored.refreshToken }),
  });
  if (!res.ok) {
    clearStoredAuth();
    throw new Error('SESSION_REVOKED');
  }
  const data = (await res.json()) as LoginResponse;
  saveStoredAuth({
    hubUrl: stored.hubUrl,
    refreshToken: data.refreshToken,
    deviceId: stored.deviceId,
    username: data.user.username,
  });
  return {
    hubUrl: stored.hubUrl,
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    deviceId: stored.deviceId,
    user: data.user,
  };
}

export async function requestWebTicket(session: LiveSession): Promise<string> {
  const res = await fetch(`${session.hubUrl}/api/v1/auth/web-ticket`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.accessToken}` },
  });
  if (!res.ok) throw new Error('获取能力市场免登票据失败');
  const data = (await res.json()) as { ticket: string };
  return data.ticket;
}
