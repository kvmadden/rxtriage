import { describe, expect, it } from "vitest";
import slice from "./world-slice.json";
import world from "./world.json";
import { buildSeed } from "./pool.js";
import { buildShowcase } from "./showcase.js";

// Every store and person the demo shows comes from the fictional Madden Mart
// world. People carry no names, only a numbered role.
const worldStores = new Map(world.stores.map((store) => [store.storeNumber, store]));
const sliceStores = new Map(slice.stores.map((store) => [store.storeNumber, store]));

function shownStores(state) {
  return [state.callout.store, ...state.pool.map((member) => member.homeStore)];
}

describe("demo data stays inside the fictional world", () => {
  it("uses only world stores, with world labels, cities and figures", () => {
    for (const store of slice.stores) {
      const source = worldStores.get(store.storeNumber);
      expect(source, `store ${store.storeNumber}`).toBeTruthy();
      for (const key of ["label", "city", "county", "district", "districtId", "weeklyScriptVolume", "pharmacists", "technicians", "tier"]) {
        expect(store[key], `${store.storeNumber} ${key}`).toEqual(source[key]);
      }
      expect(store.label).toBe(`Madden Mart #${store.storeNumber}`);
      expect(store.pharmacyManager).toBeNull();
    }
  });

  it("carries no person names", () => {
    for (const person of slice.cast.people) {
      expect(person.first).toBeNull();
      expect(person.full).toBeNull();
    }
    expect(slice.anchorStore.pharmacyManager).toBeNull();
  });

  it.each([["seed", buildSeed()], ["showcase", buildShowcase()]])("the %s shows numbered pharmacists at world stores", (_, state) => {
    for (const member of state.pool) expect(member.name).toMatch(/^Pharmacist on file \d+$/);
    for (const store of shownStores(state)) {
      expect(sliceStores.has(store.number), `store ${store.number}`).toBe(true);
      expect(store.label).toBe(sliceStores.get(store.number).label);
      expect(store.city).toBe(sliceStores.get(store.number).city);
    }
  });
});
