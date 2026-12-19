import pool from "../config/db.js";

export const createReceipt = async (
  messageId,
  userId,
  status = "sent",
) => {
  const query = `
    INSERT INTO message_receipts
    (
      message_id,
      user_id,
      status
    )
    VALUES ($1,$2,$3)
    RETURNING *
  `;

  const result = await pool.query(query, [messageId, userId, status]);

  return result.rows[0];
};


export const markMessagesSeen = async (
  roomId,
  userId
) => {

  const query = `
    UPDATE message_receipts
    SET
      status = 'seen',
      updated_at = NOW()
    WHERE user_id = $1
    AND status = 'delivered'
    AND message_id IN (
      SELECT id
      FROM messages
      WHERE room_id = $2
    )
    RETURNING *
  `;

  const result =
    await pool.query(
      query,
      [userId, roomId]
    );

  return result.rows;
};
export const markMessageDelivered = async (
    messageId,
    userId
) => {

    const query = `
        UPDATE message_receipts
        SET
            status = 'delivered',
            updated_at = NOW()
        WHERE
            message_id = $1
        AND
            user_id = $2
            AND
            status = 'sent'
        RETURNING *;
    `;

    const result = await pool.query(
        query,
        [
            messageId,
            userId
        ]
    );

    return result.rows[0];
};
