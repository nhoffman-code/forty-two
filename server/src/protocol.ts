/**
 * Server-side protocol module: re-exports the shared protocol from `core`
 * so server and client cannot drift.
 */
export { validateClientMessage } from '@forty-two/core';
export type {
  ClientMessage,
  ClientMessageType,
  ServerMessage,
  ServerMessageType,
} from '@forty-two/core';
