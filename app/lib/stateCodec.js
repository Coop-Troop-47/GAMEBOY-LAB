export function bytesToBase64(bytes) {
  const view = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.toBase64) return view.toBase64();
  let text = "";
  for (let i = 0; i < view.length; i += 8192) {
    text += String.fromCharCode(...view.subarray(i, i + 8192));
  }
  return btoa(text);
}

export function base64ToBytes(value) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(value);
  const text = atob(value);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i);
  return bytes;
}

export function encodeStateValue(value) {
  if (value instanceof Uint8Array || value instanceof Uint8ClampedArray) {
    return { __bytes: bytesToBase64(value) };
  }
  // Sprite stall counters exceed a byte. Preserve their values across JSON
  // without depending on the machine's byte order.
  if (value instanceof Uint16Array) return Array.from(value);
  if (Array.isArray(value)) return value.map(encodeStateValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, encodeStateValue(item)]));
  }
  return value;
}

export function decodeStateValue(value) {
  // A cartridge with no external RAM encodes a valid zero-length buffer.
  if (typeof value?.__bytes === "string") return base64ToBytes(value.__bytes);
  if (Array.isArray(value)) return value.map(decodeStateValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decodeStateValue(item)]));
  }
  return value;
}
