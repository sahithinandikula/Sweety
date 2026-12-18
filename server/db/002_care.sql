CREATE TABLE IF NOT EXISTS care_plans (
    user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    revision integer NOT NULL CHECK (revision > 0),
    goals jsonb NOT NULL CHECK (jsonb_typeof(goals) = 'object'),
    reminders jsonb NOT NULL CHECK (jsonb_typeof(reminders) = 'array')
);

CREATE TABLE IF NOT EXISTS care_days (
    user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date date NOT NULL,
    intake jsonb NOT NULL CHECK (jsonb_typeof(intake) = 'object'),
    completed jsonb NOT NULL CHECK (jsonb_typeof(completed) = 'array'),
    PRIMARY KEY (user_id, date)
);
