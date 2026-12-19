import http from "http";
import app from "./src/app.js";
import { initSocket } from "./src/socket/index.js";
import { userChannel } from "./src/socket/channels.js";
import { registerChatEvents } from "./src/socket/chat.socket.js";
import onlineUsers from "./src/socket/onlineUsers.js";
import { updateLastSeen } from "./src/repositories/user.repository.js";
import redisClient from "./src/config/redis.js";
import { connectProducer } from "./src/producers/messageProducer.js";

const PORT = process.env.PORT || 3000;

const server = http.createServer(app);

const io = initSocket(server);

io.on("connection", (socket) => {
  const userId = socket.user.userId;
  const connections = onlineUsers.get(userId) || new Set();
  const wasOnline = connections.size > 0;
  connections.add(socket.id);
  onlineUsers.set(userId, connections);
  socket.join(userChannel(userId));
  if (!wasOnline) io.emit("user-online", { userId });

  registerChatEvents(socket);

  socket.on("disconnect", async () => {
    connections.delete(socket.id);
    if (connections.size) return;
    onlineUsers.delete(userId);
    io.emit("user-offline", { userId });
    try {
      await updateLastSeen(userId);
    } catch (error) {
      console.error("Could not update last seen:", error.code || error.name);
    }
  });
});

const startServer = async () => {
  try {
    await redisClient.connect();

    await connectProducer();

    server.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error(error);
  }
};

startServer();
