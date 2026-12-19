import { getIO } from "./index.js";
import { roomChannel, userChannel } from "./channels.js";
import { getDirectChat } from "../repositories/directChat.repository.js";
import { getMembership } from "../repositories/room.repository.js";
import { sendMessageSchema } from "../validations/message.validation.js";
import databaseId from "../utils/databaseId.js";
import AppError from "../utils/AppError.js";
import {
  sendMessageService,
  getMessageByIdService,
  markMessagesSeenService,
  markDeliveredService,
} from "../services/message.service.js";

async function chatChannels(roomId) {
  const directChat = await getDirectChat(roomId);
  return directChat
    ? [roomChannel(roomId), userChannel(directChat.first_user_id), userChannel(directChat.second_user_id)]
    : [roomChannel(roomId)];
}

export async function broadcastMessage(message) {
  const io = getIO();
  if (io) io.to(await chatChannels(message.room_id)).emit("new-message", message);
}

export const registerChatEvents = (socket) => {
  const userId = socket.user.userId;
  const reportError = (error) => {
    if (!error.isOperational) console.error("Chat event failed:", error.code || error.name);
    socket.emit("error-message", {
      message: error.isOperational ? error.message : "The chat action could not be completed",
    });
  };

  socket.on("join-room", async (rawRoomId, acknowledge) => {
    const reply = typeof acknowledge === "function" ? acknowledge : () => {};
    try {
      const roomId = databaseId(rawRoomId);
      if (!roomId || !await getMembership({ roomId, userId })) {
        reply({ ok: false, message: "You do not have access to this conversation" });
        return;
      }
      if (!socket.connected) return;
      await socket.join(roomChannel(roomId));
      reply({ ok: true });
    } catch (error) {
      reportError(error);
      reply({ ok: false, message: "Could not subscribe to this conversation" });
    }
  });

  socket.on("send-message", async (data) => {
    try {
      const roomId = databaseId(data?.roomId);
      const validated = sendMessageSchema.safeParse(data);
      if (!roomId || !validated.success) throw new AppError("Enter a valid room and message", 400);

      const message = await sendMessageService({
        roomId,
        senderId: userId,
        content: validated.data.content,
      });
      await broadcastMessage(message);
    } catch (error) {
      reportError(error);
    }
  });

  const forwardTyping = (event, data) => {
    const roomId = databaseId(data?.roomId);
    if (!roomId || !socket.rooms.has(roomChannel(roomId))) return;
    socket.to(roomChannel(roomId)).emit(event, { userId });
  };
  socket.on("typing", (data) => forwardTyping("user-typing", data));
  socket.on("stop-typing", (data) => forwardTyping("user-stop-typing", data));

  socket.on("message-seen", async (data) => {
    try {
      const roomId = databaseId(data?.roomId);
      if (!roomId || !await getMembership({ roomId, userId })) return;
      const receipts = await markMessagesSeenService(roomId, userId);
      getIO().to(await chatChannels(roomId)).emit("messages-seen", { roomId, userId, receipts });
    } catch (error) {
      reportError(error);
    }
  });

  socket.on("message-delivered", async (data) => {
    try {
      const messageId = databaseId(data?.messageId);
      if (!messageId) return;
      const receipt = await markDeliveredService(messageId, userId);
      if (!receipt) return;
      const message = await getMessageByIdService(messageId);
      if (message) getIO().to(userChannel(message.sender_id)).emit("message-delivered-update", receipt);
    } catch (error) {
      reportError(error);
    }
  });
};
