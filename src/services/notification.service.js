import { createNotification } from "../repositories/notification.repository.js";
import { getRoomMembers } from "../repositories/room.repository.js";

export async function createNotificationService(message) {

    const members = await getRoomMembers(message.room_id);

    const recipients = members.filter(
        member => member.user_id !== message.sender_id
    );

    for (const recipient of recipients) {

        await createNotification(
            recipient.user_id,
            message.id
        );

    }

}