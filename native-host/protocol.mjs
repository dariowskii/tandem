/**
 * Protocollo native messaging: ogni messaggio è un JSON UTF-8 preceduto dalla
 * sua lunghezza su 4 byte little-endian (stdin dal browser, stdout verso il browser).
 */
export function encode(message) {
  const body = Buffer.from(JSON.stringify(message), 'utf8');
  const header = Buffer.alloc(4);
  header.writeUInt32LE(body.length, 0);
  return Buffer.concat([header, body]);
}

/** Decodifica incrementale: accumula i chunk e restituisce i messaggi completi. */
export function createDecoder(onMessage, maxBytes = 4 * 1024 * 1024) {
  let buffer = Buffer.alloc(0);
  return (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 4) {
      const len = buffer.readUInt32LE(0);
      if (len > maxBytes) throw new Error(`Messaggio troppo grande (${len} byte)`);
      if (buffer.length < 4 + len) return;
      const body = buffer.subarray(4, 4 + len).toString('utf8');
      buffer = buffer.subarray(4 + len);
      onMessage(JSON.parse(body));
    }
  };
}
