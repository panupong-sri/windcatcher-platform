import { expect, it } from "vitest";
import { daysIn, firstDay, midMonth, monthOfDay, smoothDays } from "./yearPick";

it("knows the calendar, leap years included", () => {
  expect([daysIn(2023), daysIn(2024)]).toEqual([365, 366]);
  expect([firstDay(2023, 2), firstDay(2024, 2)]).toEqual([59, 60]);
  expect(monthOfDay(2023, 364)).toBe(11);
  for (let m = 0; m < 12; m++) expect(monthOfDay(2024, midMonth(2024, m))).toBe(m);
});

it("averages across New Year and skips missing days", () => {
  expect(smoothDays([3, 0, 0, 0, 3], 3)).toEqual([2, 1, 0, 1, 2]);
  expect(smoothDays([4, null, 2], 3)).toEqual([3, 3, 3]);
});
