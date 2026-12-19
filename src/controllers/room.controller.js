import asyncHandler
from "../utils/asyncHandler.js";

import {
  createRoomService,joinRoomService, leaveRoomService, getUserRoomsService, openDirectChatService,
  getRoomMembersService
} from "../services/room.service.js";
import { getIO } from "../socket/index.js";
import { roomChannel, userChannel } from "../socket/channels.js";

export const getRoomMembers = asyncHandler(async (req, res) => {
  const members = await getRoomMembersService({
    roomId: req.params.roomId,
    userId: req.user.userId,
  });
  res.json({ success: true, members });
});

export const openDirectChat = asyncHandler(async (req, res) => {
  const userId = req.user.userId;
  const peerId = req.params.userId;
  const { roomId, created } = await openDirectChatService({ userId, peerId });
  if (created) {
    getIO()?.to([userChannel(userId), userChannel(peerId)]).emit("direct-chat-created", { roomId });
  }
  res.status(created ? 201 : 200).json({ success: true, roomId });
});

export const createRoom =
  asyncHandler(
    async (req, res) => {

      const room =
        await createRoomService({
          name:
            req.body.name,
          userId:
            req.user.userId,
        });

      res.status(201).json({
        success: true,
        room,
      });
    }
  );
  export const joinRoom =
asyncHandler(
 async (req,res) => {

   const membership =
     await joinRoomService({
       roomId:
         Number(
           req.params.roomId
         ),
       userId:
         req.user.userId,
     });

   res.status(201).json({
     success:true,
     membership,
   });
 }
);

export const leaveRoom =
asyncHandler(
 async (req,res)=>{

   const result =
     await leaveRoomService({
       roomId:Number(
         req.params.roomId
       ),
       userId:req.user.userId,
     });

   getIO()?.in(userChannel(req.user.userId)).socketsLeave(roomChannel(req.params.roomId));

   res.json({
     success:true,
     result,
   });

 }
);

export const getMyRooms =
asyncHandler(
 async (req,res)=>{

   const rooms =
     await getUserRoomsService(
       req.user.userId
     );

   res.json({
     success:true,
     rooms,
   });

 }
);
