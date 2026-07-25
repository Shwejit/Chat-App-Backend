import { getIO } from "./index.js";

import {
  sendMessageService,
  getMessageByIdService,
} from "../services/message.service.js";

import {
  markMessagesSeenService,
  markDeliveredService,
} from "../services/message.service.js";

import onlineUsers from "./onlineUsers.js";

export const registerChatEvents = (socket) => {
  socket.on("send-message", async (data) => {
    try {
      console.log("Message Received:", data);

      const { roomId, content } = data;

      const message = await sendMessageService({
        roomId,
        senderId: socket.user.userId,
        content,
      });

      const io = getIO();

      io.to(roomId.toString()).emit("new-message", message);
    } catch (error) {
      console.error("FULL ERROR:", error);

      socket.emit("error-message", {
        message: error.message,
      });
    }
  });
  socket.on("typing", ({ roomId }) => {
    socket.to(roomId.toString()).emit("user-typing", {
      userId: socket.user.userId,
    });
  });
  socket.on("stop-typing", ({ roomId }) => {
    socket.to(roomId.toString()).emit("user-stop-typing", {
      userId: socket.user.userId,
    });
  });
  socket.on("message-seen", async ({ roomId }) => {
    try {
      const updatedReceipts = await markMessagesSeenService(
        roomId,
        socket.user.userId,
      );

      const io = getIO();

      io.to(roomId.toString()).emit("messages-seen", {
        roomId,
        userId: socket.user.userId,
        receipts: updatedReceipts,
      });
    } catch (error) {
      socket.emit("error-message", {
        message: error.message,
      });
    }
  });
  socket.on("message-delivered", async ({ messageId }) => {
    try {
      console.log("========== MESSAGE DELIVERED ==========");
      console.log("Message ID:", messageId);

      const receipt = await markDeliveredService(messageId, socket.user.userId);
      console.log("Receipt:", receipt);
      if (!receipt) return;

      const io = getIO();

      const message = await getMessageByIdService(messageId);
      console.log("Message:", message);

      console.log("Sender ID:", message.sender_id);

      console.log("Online Users Map:", onlineUsers);

      
      const senderSocketId = onlineUsers.get(message.sender_id);
      console.log("Sender Socket:", senderSocketId);

      if (senderSocketId) {
        io.to(senderSocketId).emit("message-delivered-update", receipt);
      }
    } catch (error) {
      socket.emit("error-message", {
        message: error.message,
      });
    }
  });
};
