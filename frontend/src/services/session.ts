import { createContext } from 'react';

export const SessionContext = createContext({ email: '', demoEndsAt: '', logout: () => {} });
let activeAccount = '';
export const accountId = () => activeAccount;
export function setAccount(id: string) { activeAccount = id; }

export async function privateFetch(url: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  headers.set('X-Reader-Account', activeAccount);
  const result = await window.fetch(url, { ...options, headers });
  if (result.status === 401) window.location.reload();
  return result;
}
