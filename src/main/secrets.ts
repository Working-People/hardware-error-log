import { app, safeStorage } from 'electron';
import { join } from 'path';
import { existsSync, readFileSync, writeFileSync } from 'fs';

const SECRETS_FILE = join(app.getPath('userData'), 'secrets.json');

interface SecretsData {
  apiKey?: string;
}

function readSecrets(): SecretsData {
  if (!existsSync(SECRETS_FILE)) return {};
  try {
    const raw = readFileSync(SECRETS_FILE, 'utf-8');
    return JSON.parse(raw) as SecretsData;
  } catch {
    return {};
  }
}

function writeSecrets(data: SecretsData): void {
  writeFileSync(SECRETS_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

export function getApiKey(): string | null {
  const secrets = readSecrets();
  if (!secrets.apiKey) return null;
  try {
    const buffer = Buffer.from(secrets.apiKey, 'base64');
    if (safeStorage.isEncryptionAvailable()) {
      return safeStorage.decryptString(buffer);
    }
    return buffer.toString('utf-8');
  } catch {
    return null;
  }
}

export function setApiKey(apiKey: string | undefined): void {
  const secrets = readSecrets();
  if (!apiKey) {
    delete secrets.apiKey;
    writeSecrets(secrets);
    return;
  }
  try {
    if (safeStorage.isEncryptionAvailable()) {
      const encrypted = safeStorage.encryptString(apiKey);
      secrets.apiKey = encrypted.toString('base64');
    } else {
      secrets.apiKey = Buffer.from(apiKey).toString('base64');
    }
    writeSecrets(secrets);
  } catch {
    secrets.apiKey = Buffer.from(apiKey).toString('base64');
    writeSecrets(secrets);
  }
}

export function hasApiKey(): boolean {
  const secrets = readSecrets();
  return !!secrets.apiKey;
}
