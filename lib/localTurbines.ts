/** Saved custom turbines, kept in this browser only. The functions are async so
 * a server-backed store could replace them later. */
import type { CustomTurbineProfile, TurbineSelection } from "./types";

const KEY = "windcatcher:turbines";

export class StorageError extends Error {}

function write(rows: CustomTurbineProfile[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(rows));
  } catch {
    throw new StorageError("Could not save — browser storage is full or disabled.");
  }
}

export async function listCustomTurbines(): Promise<CustomTurbineProfile[]> {
  try {
    const rows: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

/** Saving under an existing name replaces that turbine. */
export async function saveCustomTurbine(name: string, spec: TurbineSelection): Promise<void> {
  const rows = await listCustomTurbines();
  if (rows.some((r) => r.name === name)) {
    write(rows.map((r) => (r.name === name ? { ...r, spec } : r)));
    return;
  }
  const id = rows.reduce((max, r) => Math.max(max, r.id), 0) + 1;
  write([...rows, { id, name, spec }]);
}

export async function deleteCustomTurbine(id: number): Promise<void> {
  write((await listCustomTurbines()).filter((r) => r.id !== id));
}
