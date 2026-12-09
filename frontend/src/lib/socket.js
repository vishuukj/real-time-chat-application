import { io } from 'socket.io-client';
import { resolveBackendUrl } from '@/lib/backendUrl';
import { getAuthToken } from '@/services/api';

const SOCKET_URL = resolveBackendUrl(process.env.NEXT_PUBLIC_SOCKET_URL);

let socketInstance = null;

export function getSocket() {
  if (!socketInstance) {
    socketInstance = io(SOCKET_URL, {
      withCredentials: true,
      auth: (cb) => cb({ token: getAuthToken() }),
      autoConnect: false,
      transports: ['websocket', 'polling'],
    });
  }
  return socketInstance;
}

export function resetSocket() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}
