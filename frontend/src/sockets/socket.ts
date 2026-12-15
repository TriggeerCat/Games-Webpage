import { io } from "socket.io-client";

import { SOCKET_URL } from "../constants/api.constants";

export const socket = io(SOCKET_URL, {
    autoConnect: false
});
