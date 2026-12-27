import assert from "node:assert/strict";
import test from "node:test";
import { gamepadName, readButtons, readStick } from "../app/lib/gamepad.js";

function pad(pressed = [], axes = [0, 0]) {
  return { axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) })) };
}

test("each Game Boy button has its place on a standard pad", () => {
  assert.deepEqual(readButtons(pad()), []);
  for (const [index, button] of [
    [0, "b"], [1, "a"], [2, "b"], [3, "a"], [8, "select"], [9, "start"],
    [12, "up"], [13, "down"], [14, "left"], [15, "right"],
  ]) assert.deepEqual(readButtons(pad([index])), [button]);
  assert.deepEqual(readButtons(pad([4, 5, 6, 7, 10, 11, 16])), []);
  assert.deepEqual(readButtons({ axes: [], buttons: [] }), []);
});

test("the stick reaches diagonals, ignores drift and does not flicker at the edge", () => {
  assert.deepEqual([...readStick(pad([], [0.2, -0.2]))], []);
  assert.deepEqual([...readStick(pad([], [0.71, -0.71]))].sort(), ["right", "up"]);
  assert.deepEqual([...readStick(pad([], [0.4, 0]))], []);
  assert.deepEqual([...readStick(pad([], [0.4, 0]), new Set(["right"]))], ["right"]);
  assert.deepEqual([...readStick(pad([], [0.3, 0]), new Set(["right"]))], []);
  assert.deepEqual([...readStick({ axes: [], buttons: [] })], []);
});

test("pad names drop the identifiers browsers add", () => {
  assert.equal(gamepadName({ id: "Xbox 360 Controller (XInput STANDARD GAMEPAD)" }), "Xbox 360 Controller");
  assert.equal(gamepadName({ id: "Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)" }), "Pro Controller");
  assert.equal(gamepadName({ id: "045e-02fd-Xbox Wireless Controller" }), "Xbox Wireless Controller");
  assert.equal(gamepadName({ id: "" }), "Gamepad");
});
