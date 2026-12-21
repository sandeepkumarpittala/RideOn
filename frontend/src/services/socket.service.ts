import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';

import { env } from '../config/env';

import type {
  ServerToClientEvents,
  ClientToServerEvents,
} from '../types/chat.types';

export type ChatSocket = Socket<
  ServerToClientEvents,
  ClientToServerEvents
>;

export function createChatSocket(
  token: string,
): ChatSocket {
  if (!token.trim()) {
    throw new Error(
      'Authentication is required for chat.',
    );
  }

  const apiUrl = new URL(
    env.API_URL,
    window.location.origin,
  );

  const socket: ChatSocket = io(apiUrl.origin, {
    path: '/socket.io',
    auth: {
      token,
    },
    autoConnect: false,
    forceNew: true,
    reconnection: true,
    reconnectionAttempts: 5,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 10000,
    transports: ['polling', 'websocket'],
  });

  return socket;
}
