import { useEffect, useState } from "react";
import type { TurbineFile } from "./wind";
import { decode, type Farm, type LayoutFile, type Rose } from "./layout";

type Data = { farm: Farm; roses: Rose[]; turbines: TurbineFile };
let pending: Promise<Data> | null = null;

/** A file from public/atlas. */
export async function json<T>(name: string): Promise<T> {
  const r = await fetch(`/atlas/${name}`);
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return r.json();
}

/** The pre-run wake tables, wind roses and power curves, loaded once per visit. */
export function useFarm() {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    pending ??= Promise.all([json<LayoutFile>("layouts.json"), json<Rose[]>("roses.json"), json<TurbineFile>("turbines.json")]).then(
      ([file, roses, turbines]) => ({ farm: decode(file), roses, turbines }),
    );
    let on = true;
    pending.then(
      (d) => on && setData(d),
      () => {
        pending = null;
        if (on) setFailed(true);
      },
    );
    return () => {
      on = false;
    };
  }, []);
  return { data, failed };
}
