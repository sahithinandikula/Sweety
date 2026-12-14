BEGIN;

CREATE TABLE users (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL CHECK (btrim(name) <> ''),
    email text NOT NULL CHECK (email = btrim(email) AND email <> ''),
    password_hash text NOT NULL
);

CREATE UNIQUE INDEX users_email_key ON users (lower(email));

CREATE TABLE readings (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    date date NOT NULL,
    slot text NOT NULL,
    value integer NOT NULL,
    CONSTRAINT readings_slot_check CHECK (
        slot IN ('Morning (fasting)', 'After breakfast', 'After lunch', 'After dinner')
    ),
    CONSTRAINT readings_value_check CHECK (value BETWEEN 40 AND 600),
    CONSTRAINT readings_user_date_slot_key UNIQUE (user_id, date, slot)
);

COMMIT;
