import pool from "../config/db.js";

export async function createNotification(userId, messageId) {
    const query = `
        INSERT INTO notifications(user_id, message_id)
        VALUES($1,$2)
        RETURNING *;
    `;

    const { rows } = await pool.query(query, [userId, messageId]);

    return rows[0];
}