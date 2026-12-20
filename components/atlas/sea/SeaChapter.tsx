"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { seaEnding, bestShallow, depthInsight, hornsRevCheck, nearestProvince, SEA_2024, SEA_CAPEX, seaInsight, spots, spotsInsight, type SeaLayer } from "@/lib/atlas/sea";
import { useMapStore } from "@/lib/atlas/store";
import { costCaution } from "@/lib/atlas/thailandInsights";
import { loadSea, useNearby, type LoadedSea } from "@/lib/atlas/useWorld";
import { ChapterEnd, ChapterIntro, Choice, Field, Panel, Slider, Step, TextButton } from "../ui";
import { SeaMap } from "./SeaMap";
import { SpotTable } from "./SpotTable";
import { WindDepth } from "./WindDepth";

export function SeaChapter() {
  const [ref, loaded, failed] = useNearby(loadSea);
  return (
    <section ref={ref} aria-labelledby="sea" className="mx-auto min-h-[900px] max-w-[1480px] border-t border-night-700 px-4 py-12 sm:px-6">
      <ChapterIntro id="sea" title="Is the sea better?">
        Open water slows the wind less than land does, and nobody lives there. But building there costs far more. See how the Gulf of Thailand and the Andaman Sea
        compare with a ridge on land and with the North Sea.
      </ChapterIntro>
      {loaded ? (
        <Seas {...loaded} />
      ) : (
        <p role={failed ? "alert" : undefined} className="py-40 text-center text-sm text-haze-400">
          {failed ? "The sea data didn't load. Check your connection and reload the page." : "Loading the sea map…"}
        </p>
      )}
    </section>
  );
}

function Seas({ sea, data, farms, coast }: LoadedSea) {
  const { turbine, set } = useMapStore();
  const costs = useDeferredValue(useMapStore((s) => s.costs));
  const [layer, setLayer] = useState<SeaLayer>("ws");
  const [capex, setCapex] = useState(SEA_2024.capex);
  const best = useMemo(() => bestShallow(sea), [sea]);
  const province = useMemo(() => nearestProvince(sea, best, data), [sea, best, data]);
  const insight = useMemo(() => seaInsight(sea, data, province), [sea, data, province]);
  const list = spots(sea, province, turbine, costs, capex);
  const caution = costCaution(farms, costs);
  return (
    <>
      <div className="mt-6 flex flex-wrap items-end gap-x-6 gap-y-4">
        <Field label="Show">
          <Choice<SeaLayer>
            label="Map layer"
            value={layer}
            onChange={setLayer}
            options={[
              { value: "ws", label: "Wind speed" },
              { value: "cf", label: "Capacity factor" },
              { value: "depth", label: "Water depth" },
            ]}
          />
        </Field>
        <Field label="Turbine, hub at 100 m">
          <Choice
            label="Turbine"
            value={turbine}
            onChange={(turbine) => set({ turbine })}
            options={[
              { value: "V80", label: "Vestas V80" },
              { value: "LOWWIND", label: "Low-wind 3.35 MW" },
            ]}
          />
        </Field>
      </div>
      <Step n={1} title="Where does it blow, and how deep is the water?">
        Most turbines at sea stand on the seabed, which works down to about {sea.fixed} m.
      </Step>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel
          title={{ ws: "Wind at sea", cf: "Capacity factor at sea", depth: "Water depth" }[layer]}
          hint={`${layer === "depth" ? "Brighter is shallower" : "Same colours as the Thailand map"}. Squares are about 5.5 km. The dashed line marks water ${sea.fixed} m deep. Hover or tap for values.`}
          insight={insight}
        >
          <SeaMap sea={sea} coast={coast} layer={layer} turbine={turbine} costs={costs} best={best} bestName={`Off ${province}`} />
        </Panel>
        <Panel title="How much sea has good wind?" hint={`Area by average wind at 100 m, up to ${sea.reach} km from shore. The white line marks the wind at Huai Bong, on land.`} insight={depthInsight(sea)}>
          <WindDepth sea={sea} />
        </Panel>
      </div>
      <Step n={2} title="Does it pay?">
        The same turbine in three places: on a Thai ridge, in the best shallow Thai water and in the North Sea.
      </Step>
      <div className="mt-4">
        <Panel
          title="One turbine, three places"
          hint={`Build cost at sea starts from IRENA's 2024 world average of $${SEA_2024.capex.toLocaleString("en-US")}/kW, and upkeep is its $${SEA_2024.om}/kW a year. Everything else, like costs on land, comes from the cost panel in the World chapter.`}
          insight={spotsInsight(list, costs)}
          actions={
            <TextButton onClick={() => setCapex(SEA_2024.capex)} disabled={capex === SEA_2024.capex}>
              Reset price
            </TextButton>
          }
        >
          <div className="mb-6 max-w-md">
            <Slider label="Build cost at sea" value={capex} display={`$${capex.toLocaleString("en-US")}/kW`} {...SEA_CAPEX} onChange={setCapex} />
          </div>
          <SpotTable spots={list} />
          <div className="mt-5 space-y-2 border-l-2 border-haze-400 pl-3 text-xs leading-relaxed text-haze-300">
            {caution && <p>{caution}</p>}
            <p>{hornsRevCheck(sea, costs)}</p>
          </div>
        </Panel>
      </div>
      <p className="mt-4 max-w-3xl text-xs leading-relaxed text-haze-400">
        Each square belongs to the nearest coast. That is not a legal sea border. Shipping lanes, fishing, marine parks and the cable to shore are
        not counted. Floating turbines could stand in deeper water, but they cost more, so they have no price here.
      </p>
      <ChapterEnd next="wind-lab" title="What can one turbine make?">
        {seaEnding(list, farms.farms.find((f) => f.name === "Huai Bong")!.turbines)}
      </ChapterEnd>
    </>
  );
}
