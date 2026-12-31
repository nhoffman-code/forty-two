import { describe, expect, it } from 'vitest';
import { clientIpFromRequest } from '../src/rate-limit.js';

describe('client IP resolution', () => {
  it('uses the forwarded client IP when the TCP peer is local Caddy', () => {
    expect(clientIpFromRequest('127.0.0.1', '203.0.113.24')).toBe('203.0.113.24');
    expect(clientIpFromRequest('::1', '2001:db8::24')).toBe('2001:db8::24');
  });

  it('ignores forwarded IPs from non-proxy peers', () => {
    expect(clientIpFromRequest('198.51.100.7', '203.0.113.24')).toBe('198.51.100.7');
    expect(clientIpFromRequest('198.51.100.7', '127.0.0.1')).toBe('198.51.100.7');
  });

  it('does not trust ambiguous or invalid forwarded values, even from local peers', () => {
    expect(clientIpFromRequest('127.0.0.1', '203.0.113.24, 198.51.100.7')).toBe('127.0.0.1');
    expect(clientIpFromRequest('127.0.0.1', 'not-an-ip')).toBe('127.0.0.1');
    expect(clientIpFromRequest('127.0.0.1', ['203.0.113.24'])).toBe('127.0.0.1');
    expect(clientIpFromRequest('127.0.0.1', undefined)).toBe('127.0.0.1');
  });

  it('recognizes IPv4-mapped loopback as a local proxy and normalizes the fallback', () => {
    expect(clientIpFromRequest('::ffff:127.0.0.1', '203.0.113.24')).toBe('203.0.113.24');
    expect(clientIpFromRequest('::ffff:198.51.100.7', undefined)).toBe('198.51.100.7');
  });
});
