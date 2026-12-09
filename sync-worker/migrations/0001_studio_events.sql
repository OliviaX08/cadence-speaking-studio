CREATE TABLE studio_events (
    seq INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
    owner TEXT NOT NULL,
    event_id TEXT NOT NULL,
    body TEXT NOT NULL
);

CREATE UNIQUE INDEX studio_owner_event ON studio_events (owner, event_id);
CREATE INDEX studio_owner_seq ON studio_events (owner, seq);
