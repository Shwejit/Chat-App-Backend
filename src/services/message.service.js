import AppError from "../utils/AppError.js";
import { publishMessageSentEvent } from "../producers/messageProducer.js";

import {
  createMessage,
  getMessagesByRoom,
  getMessageById,
} from "../repositories/message.repository.js";

import {
  getMembership,
  getRoomMembers,
} from "../repositories/room.repository.js";

import {
  createReceipt,
  markMessagesSeen,
  markMessageDelivered,
} from "../repositories/messageReceipt.repository.js";

export const sendMessageService = async ({ roomId, senderId, content }) => {
  console.log("Service Input:", {
    roomId,
    senderId,
    content,
  });

  const membership = await getMembership({
    roomId,
    userId: senderId,
  });
  // console.log("roomId:", roomId);
  // console.log("senderId:", senderId);
  // console.log("membership:", membership);

  if (!membership) {
    throw new AppError("Join room first", 403);
  }

  const message = await createMessage({
    roomId,
    senderId,
    content,
  });

  await publishMessageSentEvent({
    id: message.id,
    room_id: message.room_id,
    sender_id: message.sender_id,
    content: message.content,
    created_at: message.created_at,
});

  const members = await getRoomMembers(roomId);

  const recipients = members.filter((member) => member.user_id !== senderId);
  
  for (const recipient of recipients) {
    await createReceipt(message.id, recipient.user_id, "sent");
  }

  return message;
};

export const getMessagesService = async ({ roomId, userId, page, limit }) => {
  const membership = await getMembership({
    roomId,
    userId,
  });

  if (!membership) {
    throw new AppError("Join room first", 403);
  }

  const offset = (page - 1) * limit;

  return await getMessagesByRoom({
    roomId,
    limit,
    offset,
  });
};
export const markMessagesSeenService = async (roomId, userId) => {
  return await markMessagesSeen(roomId, userId);
};
export const markDeliveredService = async (messageId, userId) => {
  return await markMessageDelivered(messageId, userId);
};
export const getMessageByIdService = async (messageId) => {
  return await getMessageById(messageId);
};
