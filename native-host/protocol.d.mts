export function encode(message: unknown): Buffer;
export function createDecoder<T = unknown>(onMessage: (message: T) => void, maxBytes?: number): (chunk: Buffer) => void;
