-- Ops: phone for bans, arrangement disclosure override for staff reveal control.
ALTER TABLE profile ADD COLUMN phone_e164 VARCHAR(20);
CREATE INDEX profile_phone_idx ON profile(phone_e164);

CREATE TABLE phone_ban (
  phone_e164 VARCHAR(20) PRIMARY KEY,
  reason VARCHAR(300),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE date_arrangement ADD COLUMN disclosure_override VARCHAR(16) NOT NULL DEFAULT 'AUTO';
-- AUTO | FORCE_REVEAL | FORCE_HIDE
