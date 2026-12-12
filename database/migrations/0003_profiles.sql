CREATE TABLE profiles (
    user_id text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
    username text UNIQUE CHECK (username ~ '^[a-z0-9_]{3,32}$'),
    display_name text NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 80),
    biography text NOT NULL DEFAULT '' CHECK (char_length(biography) <= 500),
    avatar_url text CHECK (char_length(avatar_url) <= 2048 AND avatar_url ~ '^https://'),
    preferred_language text NOT NULL DEFAULT 'mnw' CHECK (preferred_language IN ('mnw', 'en', 'my')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION monecho_create_profile() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO public.profiles (user_id, display_name, avatar_url)
    VALUES (NEW.id, NEW.name, NEW.image) ON CONFLICT (user_id) DO NOTHING;
    RETURN NEW;
END;
$$;

CREATE TRIGGER create_user_profile AFTER INSERT ON "user"
FOR EACH ROW EXECUTE FUNCTION monecho_create_profile();

INSERT INTO profiles (user_id, display_name, avatar_url)
SELECT id, name, image FROM "user" ON CONFLICT (user_id) DO NOTHING;
