import { spawnSync } from "node:child_process";

const SCREEN_BYTES = 160 * 144 * 4;

export function decodeReference(path) {
  const result = spawnSync("ffmpeg", [
    "-v", "error",
    "-i", path,
    "-f", "rawvideo",
    "-pix_fmt", "rgba",
    "-",
  ], { maxBuffer: SCREEN_BYTES * 2 });
  if (result.status !== 0) {
    throw new Error(result.stderr.toString() || `Could not decode ${path}.`);
  }
  if (result.stdout.length !== SCREEN_BYTES) {
    throw new Error(`${path} is not a 160×144 RGBA reference.`);
  }
  return new Uint8Array(result.stdout);
}

// Numbers the pixels by colour, in the order the colours first appear.
function colorIndexes(bytes) {
  const seen = new Map();
  const indexes = new Uint16Array(bytes.length / 4);
  for (let pixel = 0; pixel < indexes.length; pixel += 1) {
    const offset = pixel * 4;
    const color = (bytes[offset] << 16) | (bytes[offset + 1] << 8) | bytes[offset + 2];
    if (!seen.has(color)) seen.set(color, seen.size);
    indexes[pixel] = seen.get(color);
  }
  return { indexes, count: seen.size };
}

// The Hungarian method: the pairing of rows and columns with the largest total.
function maximumAssignment(weights) {
  const size = weights.length;
  const u = new Float64Array(size + 1);
  const v = new Float64Array(size + 1);
  const p = new Int32Array(size + 1);
  const way = new Int32Array(size + 1);
  for (let row = 1; row <= size; row += 1) {
    p[0] = row;
    let column = 0;
    const min = new Float64Array(size + 1);
    min.fill(Number.POSITIVE_INFINITY);
    const used = new Uint8Array(size + 1);
    do {
      used[column] = 1;
      const matchedRow = p[column];
      let delta = Number.POSITIVE_INFINITY;
      let nextColumn = 0;
      for (let candidate = 1; candidate <= size; candidate += 1) {
        if (used[candidate]) continue;
        const cost = -weights[matchedRow - 1][candidate - 1] - u[matchedRow] - v[candidate];
        if (cost < min[candidate]) {
          min[candidate] = cost;
          way[candidate] = column;
        }
        if (min[candidate] < delta) {
          delta = min[candidate];
          nextColumn = candidate;
        }
      }
      for (let candidate = 0; candidate <= size; candidate += 1) {
        if (used[candidate]) {
          u[p[candidate]] += delta;
          v[candidate] -= delta;
        } else min[candidate] -= delta;
      }
      column = nextColumn;
    } while (p[column] !== 0);
    do {
      const previous = way[column];
      p[column] = p[previous];
      column = previous;
    } while (column !== 0);
  }
  let score = 0;
  for (let column = 1; column <= size; column += 1) {
    score += weights[p[column] - 1][column - 1];
  }
  return score;
}

// Compares two pictures by their shapes. Each colour in one stands for a colour in the
// other, paired so that the most pixels match.
export function compareStructure(actual, expected) {
  const ours = colorIndexes(actual);
  const theirs = colorIndexes(expected);
  const size = Math.max(ours.count, theirs.count);
  const weights = Array.from({ length: size }, () => new Float64Array(size));
  ours.indexes.forEach((color, pixel) => {
    weights[color][theirs.indexes[pixel]] += 1;
  });
  const pixels = ours.indexes.length;
  return {
    mismatched: pixels - maximumAssignment(weights),
    pixels,
    actualColors: ours.count,
    referenceColors: theirs.count,
  };
}
