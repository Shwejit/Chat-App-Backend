import pool from "../config/db.js";

export const createRoom = async ({ name, createdBy }, db = pool) => {
  const query = `
    INSERT INTO rooms (
      name,
      created_by
    )
    VALUES ($1,$2)
    RETURNING *
  `;

  const result = await db.query(query, [name, createdBy]);

  return result.rows[0];
};

export const addMemberToRoom = async ({ roomId, userId }, db = pool) => {
  const query = `
    INSERT INTO room_members(
      user_id,
      room_id
    )
    VALUES($1,$2)
    RETURNING *
  `;

  const result = await db.query(query, [userId, roomId]);

  return result.rows[0];
};

export const addMemberToGroupRoom = async ({ roomId, userId }) => {
  const { rows } = await pool.query(
    `INSERT INTO room_members (user_id, room_id)
     SELECT $2, r.id FROM rooms r
     WHERE r.id = $1
       AND NOT EXISTS (SELECT 1 FROM direct_chats d WHERE d.room_id = r.id)
     RETURNING *`,
    [roomId, userId],
  );
  return rows[0];
};

export const getMembership = async ({ roomId, userId }) => {
  const query = `
    SELECT *
    FROM room_members
    WHERE room_id = $1
    AND user_id = $2
  `;

  const result = await pool.query(query, [roomId, userId]);

  return result.rows[0];
};

export const removeMemberFromRoom = async ({ roomId, userId }) => {
  const query = `
    DELETE FROM room_members
    WHERE room_id = $1
    AND user_id = $2
    RETURNING *
  `;

  const result = await pool.query(query, [roomId, userId]);

  return result.rows[0];
};
export const getUserRooms = async (userId) => {
  const query = `
    SELECT
      r.*,
      peer.id AS direct_peer_id,
      peer.name AS direct_peer_name
    FROM rooms r
    INNER JOIN room_members rm
      ON rm.room_id = r.id
    LEFT JOIN direct_chats d ON d.room_id = r.id
    LEFT JOIN users peer ON peer.id = CASE
      WHEN d.first_user_id = $1 THEN d.second_user_id
      ELSE d.first_user_id
    END
    WHERE rm.user_id = $1
    ORDER BY r.created_at DESC
  `;

  const result = await pool.query(query, [userId]);

  return result.rows;
};
export const getRoomMembers = async (roomId) => {
  const query = `
    SELECT user_id
    FROM room_members
    WHERE room_id = $1
  `;

  const result = await pool.query(query, [roomId]);

  return result.rows;
};

export const getRoomMemberProfiles = async (roomId) => {
  const query = `
    SELECT DISTINCT u.id, u.name
    FROM room_members rm
    INNER JOIN users u ON u.id = rm.user_id
    WHERE rm.room_id = $1
    ORDER BY u.name, u.id
  `;

  const result = await pool.query(query, [roomId]);
  return result.rows;
};
