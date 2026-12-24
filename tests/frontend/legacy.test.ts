import { it, expect } from "vitest";
import { fixture } from "../fixtures/demo";
import { initial, restore, key, schema } from "../../src/data";
import { decode } from "../../src/discovery";
it("reads original profiles, private notes, saved links and shared filters", () => {
  const i = fixture().issues[0],
    ref = { title: i.title, url: i.url };
  const value = {
    ...initial,
    light: true,
    tracker: { 100: { ...ref, stage: "Working", note: "private" } },
    bookmarks: { 100: ref },
  };
  localStorage.setItem(key, JSON.stringify(value));
  expect(restore()).toMatchObject(value);
  expect(schema.parse(fixture()).issues[0].id).toBe(100);
  expect(decode('{"q":"#128","quick":2}')?.q).toBe("#128");
  localStorage.removeItem(key);
});
it("recovers valid notes and bookmarks when another field is corrupt", () => {
  const ref = { title: "Issue", url: fixture().issues[0].url };
  const raw = JSON.stringify({
    ...initial,
    profile: null,
    bookmarks: { 100: ref },
    tracker: { 100: { ...ref, stage: "Working", note: "keep me" } },
  });
  localStorage.setItem(key, raw);
  expect(restore().tracker[100].note).toBe("keep me");
  expect(restore().bookmarks[100]).toEqual(ref);
  expect(localStorage.getItem(key + "-recovery")).toBe(raw);
  localStorage.removeItem(key);
  localStorage.removeItem(key + "-recovery");
});
