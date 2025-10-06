// src/utils/sdp-compression.ts
import pako from 'pako';

export function compressAndEncode(sdp: string): string {
  try {
    // Convert string to Uint8Array
    const textEncoder = new TextEncoder();
    const data = textEncoder.encode(sdp);

    // Compress with gzip
    const compressed = pako.gzip(data);

    // Convert to base64url (URL-safe)
    const base64 = btoa(String.fromCharCode(...compressed));
    return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  } catch (error) {
    console.error('Compression error:', error);
    throw new Error('Failed to compress SDP data');
  }
}

export function decodeAndDecompress(encoded: string): string {
  try {
    // Convert base64url back to base64
    const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padding = (4 - (base64.length % 4)) % 4;
    const padded = base64 + '='.repeat(padding);

    // Decode from base64
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    // Decompress
    const decompressed = pako.ungzip(bytes);

    // Convert back to string
    const textDecoder = new TextDecoder();
    return textDecoder.decode(decompressed);
  } catch (error) {
    console.error('Decompression error:', error);
    throw new Error('Failed to decompress SDP data');
  }
}
