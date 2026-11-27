import { promises as fs } from "node:fs";
import path from "node:path";

export const ENV_FILE = path.join(process.cwd(), ".env.local");

export async function readEnvFile(file = ENV_FILE) {
  const values = {};
  let raw = "";
  try {
    raw = await fs.readFile(file, "utf8");
  } catch {
    return values;
  }
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index < 0) continue;
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

export async function updateEnvFile(updates, file = ENV_FILE) {
  let raw = "";
  try {
    raw = await fs.readFile(file, "utf8");
  } catch {
    raw = "";
  }
  const lines = raw.split(/\r?\n/);
  const seen = new Set();
  const next = lines.map((line) => {
    const index = line.indexOf("=");
    if (index < 0 || line.trim().startsWith("#")) return line;
    const key = line.slice(0, index).trim();
    if (!(key in updates)) return line;
    seen.add(key);
    return `${key}="${String(updates[key]).replace(/"/g, '\\"')}"`;
  });
  for (const [key, value] of Object.entries(updates)) {
    if (!seen.has(key)) next.push(`${key}="${String(value).replace(/"/g, '\\"')}"`);
  }
  await fs.writeFile(file, `${next.join("\n").replace(/\n+$/, "")}\n`, "utf8");
}

export function maskConnectionString(uri) {
  try {
    const url = new URL(uri);
    return `${url.protocol}//${url.username}:***@${url.host}${url.pathname}`;
  } catch {
    return "[unparseable connection string]";
  }
}
