"use client";

import { io } from "socket.io-client";

// This module is also evaluated while the server renders client components, so it must not connect on import.
// RealtimeProvider opens the connection in the browser once its listeners are attached.
export const socket = io(process.env.NEXT_PUBLIC_WEBSOCKET_URL || "", {autoConnect: false});
