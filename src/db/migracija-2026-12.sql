-- Migrācija esošai datubāzei (2026. gada decembris). Drīkst palaist atkārtoti.
-- schema.sql esošas tabulas nemaina (CREATE TABLE IF NOT EXISTS), tāpēc izmaiņas ir šeit.
-- Palaišana: npm run db:migracija (DATABASE_URL norāda uz vajadzīgo zaru) vai Neon SQL Editor.

-- 1. Atbildes laiks 5–20 s (iepriekš 10–20 s)
ALTER TABLE speles DROP CONSTRAINT IF EXISTS speles_taimeris_s_check;
ALTER TABLE speles ADD CONSTRAINT speles_taimeris_s_check CHECK (taimeris_s BETWEEN 5 AND 20);

-- 2. Tēmas paslēpšana: tēmu, kas bija tikai beigušās spēlēs, nedzēš (kartas → temas ir RESTRICT),
--    bet atzīmē ar dzesta_laiks. Nosaukumam jābūt unikālam tikai starp aktīvajām tēmām.
ALTER TABLE temas ADD COLUMN IF NOT EXISTS dzesta_laiks timestamptz;
ALTER TABLE temas DROP CONSTRAINT IF EXISTS temas_nosaukums_key;
DROP INDEX IF EXISTS temas_nosaukums_lower_idx;
CREATE UNIQUE INDEX IF NOT EXISTS temas_nosaukums_aktivas_idx
  ON temas(lower(nosaukums)) WHERE dzesta_laiks IS NULL;
