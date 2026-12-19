import {
  createRoom,
  addMemberToRoom,
  addMemberToGroupRoom,
  getMembership,
  getRoomMemberProfiles,
  removeMemberFromRoom,
  getUserRooms
} from "../repositories/room.repository.js";

import AppError from "../utils/AppError.js";
import { getDirectChat, getOrCreateDirectChat } from "../repositories/directChat.repository.js";
import { getUserById } from "../repositories/user.repository.js";
import databaseId from "../utils/databaseId.js";

export const getRoomMembersService = async ({ roomId, userId }) => {
  if (!databaseId(roomId)) throw new AppError("Enter a valid room ID", 400);
  const membership = await getMembership({ roomId, userId });
  if (!membership || await getDirectChat(roomId)) {
    throw new AppError("Join the group room to see its members", 403);
  }
  return getRoomMemberProfiles(roomId);
};

export const createRoomService = async ({ name, userId }) => {
  const room = await createRoom({
    name,
    createdBy: userId,
  });

  await addMemberToRoom({
    roomId: room.id,
    userId,
  });

  return room;
};
export const joinRoomService = async ({ roomId, userId }) => {
  if (!databaseId(roomId)) throw new AppError("Enter a valid room ID", 400);
  if (await getDirectChat(roomId)) throw new AppError("Direct chats are private", 403);
  const membership = await getMembership({
    roomId,
    userId,
  });

  if (membership) {
    throw new AppError("Already joined room", 409);
  }

  const joined = await addMemberToGroupRoom({ roomId, userId });
  if (!joined) throw new AppError("Room not found", 404);
  return joined;
};
export const leaveRoomService =
async ({
  roomId,
  userId,
}) => {
  if (!databaseId(roomId)) throw new AppError("Enter a valid room ID", 400);
  if (await getDirectChat(roomId)) throw new AppError("Direct chats have a fixed pair of participants", 403);

  const membership =
    await getMembership({
      roomId,
      userId,
    });

  if (!membership) {
    throw new AppError(
      "You are not a member of this room",
      404
    );
  }

  return await removeMemberFromRoom({
    roomId,
    userId,
  });
};

export const openDirectChatService = async ({ userId, peerId }) => {
  const initiator = databaseId(userId);
  const recipient = databaseId(peerId);
  if (!initiator) throw new AppError("Invalid user session", 401);
  if (!recipient) throw new AppError("Enter a valid user ID", 400);
  if (initiator === recipient) throw new AppError("Choose another person to message", 400);
  if (!await getUserById(recipient)) throw new AppError("User not found", 404);
  return getOrCreateDirectChat(initiator, recipient);
};

export const getUserRoomsService =
async (userId) => {

  return await getUserRooms(
    userId
  );

};
