-- Floor plan: one per event, auto-created on first visit
CREATE TABLE IF NOT EXISTS floor_plans (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    event_id    UUID NOT NULL UNIQUE REFERENCES events(id) ON DELETE CASCADE,
    width       INTEGER NOT NULL DEFAULT 1200,
    height      INTEGER NOT NULL DEFAULT 800,
    created_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_floor_plans_event ON floor_plans(event_id);

-- The 6 round tables at fixed positions
CREATE TABLE IF NOT EXISTS round_tables (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    floor_plan_id   UUID NOT NULL REFERENCES floor_plans(id) ON DELETE CASCADE,
    label           VARCHAR(50) NOT NULL,
    position_x      INTEGER NOT NULL,
    position_y      INTEGER NOT NULL,
    radius          INTEGER NOT NULL DEFAULT 60,
    capacity        INTEGER NOT NULL DEFAULT 8,
    created_at      TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_round_tables_floor_plan ON round_tables(floor_plan_id);

-- Persistent seat assignments (survive page refresh)
CREATE TABLE IF NOT EXISTS table_seats (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    table_id    UUID NOT NULL REFERENCES round_tables(id) ON DELETE CASCADE,
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    seat_index  INTEGER NOT NULL,
    joined_at   TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_table_seat UNIQUE(table_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_table_seats_table ON table_seats(table_id);
CREATE INDEX IF NOT EXISTS idx_table_seats_user  ON table_seats(user_id);
