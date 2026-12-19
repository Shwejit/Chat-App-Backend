import { createInterface } from "node:readline/promises";
import { io } from "socket.io-client";

const terminal = createInterface({
  input: process.stdin,
  output: process.stdout,
});

const roomId = Number(await terminal.question("Local room ID: "));
const token = (await terminal.question("Access token (raw JWT): ")).trim();

const socket = io("http://localhost:3000", {
  extraHeaders: { authorization: token },
  reconnection: false,
});

socket.on("connect", () => {
  socket.emit("join-room", roomId);
  console.log("Connected. Type a message and press Enter to send.");
});

socket.on("new-message", (message) => {
  console.log("Received:", message);

  if (process.argv[2] === "receiver") {
    socket.emit("message-delivered", { messageId: message.id });
    console.log("Reported delivery for message:", message.id);
  }
});

socket.on("message-delivered-update", (receipt) => {
  console.log("Delivery receipt received:", receipt);
});

socket.on("messages-seen", (update) => {
  console.log("Seen update:", update);
});

socket.on("error-message", (error) => console.error("Send error:", error));
socket.on("connect_error", (error) => {
  console.error("Connection error:", error.message);
  socket.disconnect();
  terminal.close();
});

terminal.on("line", (line) => {
  const content = line.trim();
  if (!socket.connected || !content) return;

  if (content === "/seen" && process.argv[2] === "receiver") {
    socket.emit("message-seen", { roomId });
    return;
  }

  socket.emit("send-message", { roomId, content });
});