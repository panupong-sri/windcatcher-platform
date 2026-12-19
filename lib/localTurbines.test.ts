import { beforeEach, describe, expect, it, vi } from "vitest";
import { deleteCustomTurbine, listCustomTurbines, saveCustomTurbine, StorageError } from "./localTurbines";
import type { TurbineSelection } from "./types";

const spec = (ratedKw: number): TurbineSelection => ({
  kind: "customParametric",
  name: "T",
  params: { ratedKw, rotorDiameterM: 120, hubHeightM: 100, cutInMs: 3, ratedMs: 12, cutOutMs: 25 },
});

let data: Map<string, string>;

beforeEach(() => {
  data = new Map();
  vi.stubGlobal("window", {
    localStorage: { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) },
  });
});

describe("saved turbines", () => {
  it("starts empty, saves and deletes", async () => {
    expect(await listCustomTurbines()).toEqual([]);
    await saveCustomTurbine("A", spec(1000));
    await saveCustomTurbine("B", spec(2000));
    await deleteCustomTurbine(1);
    expect((await listCustomTurbines()).map((t) => t.name)).toEqual(["B"]);
    await saveCustomTurbine("C", spec(3000));
    expect((await listCustomTurbines()).map((t) => t.id)).toEqual([2, 3]);
  });

  it("replaces a turbine saved under the same name", async () => {
    await saveCustomTurbine("A", spec(1000));
    await saveCustomTurbine("A", spec(1500));
    expect(await listCustomTurbines()).toEqual([{ id: 1, name: "A", spec: spec(1500) }]);
  });

  it("survives damaged data", async () => {
    data.set("windcatcher:turbines", "{oops");
    expect(await listCustomTurbines()).toEqual([]);
  });

  it("explains a full or disabled storage", async () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => null,
        setItem: () => {
          throw new Error("QuotaExceededError");
        },
      },
    });
    await expect(saveCustomTurbine("A", spec(1))).rejects.toBeInstanceOf(StorageError);
  });
});
