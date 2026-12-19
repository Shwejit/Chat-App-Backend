CREATE TABLE IF NOT EXISTS direct_chats (
  room_id INTEGER PRIMARY KEY REFERENCES rooms(id) ON DELETE CASCADE,
  first_user_id INTEGER NOT NULL REFERENCES users(id),
  second_user_id INTEGER NOT NULL REFERENCES users(id),
  CHECK (first_user_id < second_user_id),
  UNIQUE (first_user_id, second_user_id)
);

CREATE INDEX IF NOT EXISTS direct_chats_second_user_idx
  ON direct_chats (second_user_id);
