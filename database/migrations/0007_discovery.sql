-- Preserve source text. Use the same NFC and whitespace rules at read and write time.
CREATE FUNCTION catalog_key(value text) RETURNS text LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT lower(trim(regexp_replace(normalize(value, NFC), '[[:space:] ]+', ' ', 'g')))
$$;

-- A necessary, never sufficient, test for a literal substring of at least two characters.
CREATE FUNCTION search_pairs(value text) RETURNS text[] LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT ARRAY(SELECT substr(value,i,2) FROM generate_series(1,length(value)-1) i)
$$;

ALTER TABLE podcasts
  ADD COLUMN title_key text GENERATED ALWAYS AS (catalog_key(title)) STORED,
  ADD COLUMN description_key text GENERATED ALWAYS AS (catalog_key(description)) STORED,
  ADD COLUMN is_featured boolean NOT NULL DEFAULT false,
  ADD COLUMN featured_at timestamptz,
  ADD COLUMN featured_order int,
  ADD CONSTRAINT feature_state CHECK (
    (is_featured AND status='published' AND featured_at IS NOT NULL AND featured_order IS NOT NULL AND featured_order >= 0)
    OR (NOT is_featured AND featured_at IS NULL AND featured_order IS NULL)
  );

CREATE FUNCTION reset_feature() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status='published' AND NEW.status<>'published' THEN
    NEW.is_featured := false;
    NEW.featured_at := NULL;
    NEW.featured_order := NULL;
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER reset_feature BEFORE UPDATE OF status ON podcasts
  FOR EACH ROW EXECUTE FUNCTION reset_feature();

ALTER TABLE episodes
  ADD COLUMN title_key text GENERATED ALWAYS AS (catalog_key(title)) STORED,
  ADD COLUMN description_key text GENERATED ALWAYS AS (catalog_key(description)) STORED;

CREATE INDEX podcast_suggestions ON podcasts USING gin(search_pairs(title_key)) WHERE status='published';
CREATE INDEX episode_suggestions ON episodes USING gin(search_pairs(title_key)) WHERE status='published' AND audio_status='ready';
CREATE INDEX podcasts_featured ON podcasts(featured_order, featured_at DESC, id) WHERE is_featured AND status='published';
CREATE INDEX listening_activity ON listening_history(last_listened_at DESC) INCLUDE (episode_id,user_id) WHERE position_seconds>0;

UPDATE categories c SET description=d.summary, updated_at=now()
FROM (VALUES
  ('mon-history','Explore Mon kingdoms, historic places and memories passed down through generations.'),
  ('mon-culture','Hear the stories behind Mon festivals, food, music and everyday traditions.'),
  ('mon-literature','Discover Mon poetry, readings and conversations with writers.'),
  ('mon-language','Practise Mon words, pronunciation and conversations for daily life.'),
  ('education','Learn with teachers and students in Mon communities worldwide.'),
  ('technology','Explore digital tools, software and technology in everyday life.'),
  ('business','Hear from entrepreneurs about building a business and serving local communities.'),
  ('news-and-society','Follow current affairs and discussions about social change.'),
  ('interviews','Get to know the people shaping Mon communities through conversations.'),
  ('storytelling','Listen to folktales, personal memories and original stories.'),
  ('health-and-lifestyle','Explore daily routines, wellbeing and family life.'),
  ('personal-development','Build skills and habits for work, study and personal goals.')
) d(slug,summary)
WHERE c.slug=d.slug AND trim(c.description)='';
