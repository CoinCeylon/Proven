import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// jsdom's File.arrayBuffer() returns a buffer Node's Web Crypto does not accept; copy it into a Buffer.
const subtle = globalThis.crypto?.subtle;
if (subtle) {
  const digest = subtle.digest.bind(subtle);
  subtle.digest = (algorithm, data) => digest(algorithm, Buffer.from(data as ArrayBuffer));
}

afterEach(() => {
  cleanup();
});
