import pool from "../config/db.js";
import { createRoom, addMemberToRoom } from "./room.repository.js";

export async function getOrCreateDirectChat(userId, peerId) {
  const first = Math.min(userId, peerId);
  const second = Math.max(userId, peerId);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    // Serialize creation for this pair, including requests started by opposite participants.
    await client.query("SELECT pg_advisory_xact_lock($1::integer, $2::integer)", [first, second]);
    const existing = await client.query(
      `SELECT room_id FROM direct_chats WHERE first_user_id = $1 AND second_user_id = $2`,
      [first, second],
    );
    if (existing.rows[0]) {
      await client.query("COMMIT");
      return { roomId: existing.rows[0].room_id, created: false };
    }

    const room = await createRoom({ name: "Direct chat", createdBy: userId }, client);
    await client.query(
      "INSERT INTO direct_chats (room_id, first_user_id, second_user_id) VALUES ($1, $2, $3)",
      [room.id, first, second],
    );
    await addMemberToRoom({ roomId: room.id, userId }, client);
    await addMemberToRoom({ roomId: room.id, userId: peerId }, client);
    await client.query("COMMIT");
    return { roomId: room.id, created: true };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getDirectChat(roomId) {
  const { rows } = await pool.query(
    "SELECT first_user_id, second_user_id FROM direct_chats WHERE room_id = $1",
    [roomId],
  );
  return rows[0];
}
