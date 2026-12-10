import assert from "node:assert/strict";
import { test } from "node:test";
import { guessSong, lyricsFromLrc, parseLrc, pickNeteaseSong, pickRecord, songOf } from "./song.js";

test("guessSong: the usual YouTube title shapes", () => {
  assert.deepEqual(guessSong("ヨルシカ - 春泥棒（OFFICIAL VIDEO）", "ヨルシカ / n-buna Official"), {
    track: "春泥棒",
    artist: "ヨルシカ",
  });
  assert.deepEqual(guessSong("約束 / リリィさよなら。", "リリィさよなら。"), {
    track: "約束",
    artist: "リリィさよなら。",
  });
  assert.deepEqual(guessSong("春泥棒", "ヨルシカ - Topic"), { track: "春泥棒", artist: "ヨルシカ" });
  assert.deepEqual(guessSong("【MV】Song Name - Artist", "Artist"), { track: "Song Name", artist: "Artist" });
  assert.deepEqual(guessSong("Idol (Official Music Video)", "YOASOBI"), { track: "Idol", artist: "YOASOBI" });
  assert.deepEqual(guessSong(null, "Someone"), { track: null, artist: "Someone" });
});

test("songOf: the owner's fields win over the guess", () => {
  assert.deepEqual(songOf({ title: "a - b", channel: "c", track: "T", artist: null }), { track: "T", artist: "a" });
});

test("parseLrc: timestamps, repeated stamps, metadata lines", () => {
  const lines = parseLrc("[ar:x]\n[00:01.50]one\n[00:10.00][00:20.00]again\n\n[00:05]two");
  assert.deepEqual(lines, [
    { time: 1.5, text: "one" },
    { time: 5, text: "two" },
    { time: 10, text: "again" },
    { time: 20, text: "again" },
  ]);
});

test("pickRecord: synced and same length first; other lengths lose their timings", () => {
  const records = [
    { id: 1, duration: 200, plainLyrics: "p", syncedLyrics: null },
    { id: 2, duration: 241, plainLyrics: "p", syncedLyrics: "[00:01]x" },
    { id: 3, duration: 280, plainLyrics: "p", syncedLyrics: "[00:01]x" },
  ];
  assert.deepEqual(pickRecord(records, 240), { record: records[1], timed: true });
  assert.equal(pickRecord(records, 400).timed, false);
  assert.equal(pickRecord([], 240), null);
});

test("parseLrc: drops NetEase credit lines", () => {
  const lines = parseLrc("[00:00.000] 作词 : doriko\n[00:01.000] 作曲 : doriko\n[00:35.600]好きな人と歩いた場所も");
  assert.deepEqual(lines, [{ time: 35.6, text: "好きな人と歩いた場所も" }]);
});

test("lyricsFromLrc: timed when stamped, plain text otherwise", () => {
  assert.deepEqual(lyricsFromLrc("[00:01.00]a\n[00:02.00]b"), {
    timed: true,
    lines: [
      { time: 1, text: "a" },
      { time: 2, text: "b" },
    ],
    plain: "a\nb",
  });
  assert.deepEqual(lyricsFromLrc("a\nb"), { timed: false, lines: null, plain: "a\nb" });
});

test("pickNeteaseSong: same title and length, the artist's own first", () => {
  const songs = [
    { id: 1, name: "空屋-《letter song》中翻", ar: [{ name: "镇情" }], dt: 335_000 },
    { id: 2, name: "letter song", ar: [{ name: "doriko" }], dt: 336_000 },
    { id: 3, name: "Letter Song", ar: [{ name: "ヲタみん" }], dt: 335_046 },
    { id: 4, name: "letter song", ar: [{ name: "doriko" }], dt: 338_200 },
  ];
  const song = { track: "Letter Song", artist: "ヲタみん" };
  assert.equal(pickNeteaseSong(songs, song, 335).id, 3);
  assert.equal(pickNeteaseSong(songs, { track: "Letter Song", artist: "someone" }, 336).id, 2);
  assert.equal(pickNeteaseSong(songs, song, 300), null);
  assert.equal(pickNeteaseSong(songs, song, null).id, 3);
  assert.equal(pickNeteaseSong(songs, { track: "Letter Song", artist: null }, null), null);
});
