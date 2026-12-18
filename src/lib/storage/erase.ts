import Dexie from "dexie";
import { db } from "../db/database";

const EXPIRED = "expires=Thu, 01 Jan 1970 00:00:00 GMT";

function cookieNames(cookie: string): string[] {
  return cookie
    .split(";")
    .map((pair) => pair.split("=")[0].trim())
    .filter((name) => name.length > 0);
}

function cookiePaths(pathname: string): string[] {
  const segments = pathname.split("/").filter(Boolean);
  const paths = ["/"];
  for (let i = 1; i <= segments.length; i++) {
    paths.push("/" + segments.slice(0, i).join("/"));
  }
  return paths;
}

function cookieDomains(hostname: string): (string | null)[] {
  const parts = hostname.split(".");
  const domains: (string | null)[] = [null];
  if (/^[\d.]+$/.test(hostname) || hostname.includes(":")) return domains;
  for (let i = 0; i < parts.length - 1; i++) {
    domains.push(parts.slice(i).join("."));
  }
  return domains;
}

export function cookieExpirations(cookie: string, hostname: string, pathname: string): string[] {
  const result: string[] = [];
  for (const name of cookieNames(cookie)) {
    for (const path of cookiePaths(pathname)) {
      for (const domain of cookieDomains(hostname)) {
        const domainPart = domain ? `; domain=${domain}` : "";
        result.push(`${name}=; ${EXPIRED}; path=${path}${domainPart}`);
      }
    }
  }
  return result;
}

async function databaseNames(): Promise<string[]> {
  const names = new Set<string>([db.name]);
  if (typeof indexedDB !== "undefined" && typeof indexedDB.databases === "function") {
    for (const info of await indexedDB.databases()) {
      if (info.name) names.add(info.name);
    }
  }
  return [...names];
}

async function eraseIndexedDb() {
  db.close();
  for (const name of await databaseNames()) {
    await Dexie.delete(name);
  }
}

function eraseWebStorage() {
  if (typeof localStorage !== "undefined") localStorage.clear();
  if (typeof sessionStorage !== "undefined") sessionStorage.clear();
}

function eraseCookies() {
  if (typeof document === "undefined") return;
  for (const expiration of cookieExpirations(
    document.cookie,
    location.hostname,
    location.pathname,
  )) {
    document.cookie = expiration;
  }
}

async function eraseCaches() {
  if (typeof caches === "undefined") return;
  for (const key of await caches.keys()) {
    await caches.delete(key);
  }
}

async function eraseServiceWorkers() {
  if (typeof navigator === "undefined" || !navigator.serviceWorker) return;
  for (const registration of await navigator.serviceWorker.getRegistrations()) {
    await registration.unregister();
  }
}

export async function eraseLocalData() {
  eraseWebStorage();
  eraseCookies();
  await Promise.allSettled([eraseCaches(), eraseServiceWorkers()]);
  await eraseIndexedDb();
}
