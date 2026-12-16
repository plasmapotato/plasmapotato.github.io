-- Only running totals are stored. There is no row for a visitor, a visit or a click.

-- One comparison between two delays: centre - 5 and centre + 5 seconds.
CREATE TABLE rounds (
  id INTEGER PRIMARY KEY,
  centre INTEGER NOT NULL CHECK (centre BETWEEN 10 AND 60)
);

-- Page loads that were still open, with no click yet, when the earlier glow was due.
CREATE TABLE views (
  round_id INTEGER NOT NULL REFERENCES rounds (id),
  delay INTEGER NOT NULL,
  total INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (round_id, delay)
) WITHOUT ROWID;

-- First clicks, grouped into five second ranges. The last range is "60 or more".
CREATE TABLE clicks (
  round_id INTEGER NOT NULL REFERENCES rounds (id),
  delay INTEGER NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'phone')),
  from_second INTEGER NOT NULL CHECK (from_second BETWEEN 0 AND 60 AND from_second % 5 = 0),
  total INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (round_id, delay, channel, from_second)
) WITHOUT ROWID;

INSERT INTO rounds (id, centre) VALUES (1, 30);
