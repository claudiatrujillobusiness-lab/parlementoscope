-- Schéma initial proposé pour PostgreSQL.
-- À adapter après inspection et validation des données sources.

CREATE TABLE deputes (
  id BIGINT PRIMARY KEY,
  nom TEXT NOT NULL,
  prenom TEXT,
  groupe_politique TEXT,
  circonscription TEXT,
  departement TEXT,
  source_id TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE commissions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nom TEXT NOT NULL UNIQUE,
  source_id TEXT UNIQUE
);

CREATE TABLE thematiques (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nom TEXT NOT NULL UNIQUE,
  description TEXT
);

CREATE TABLE interventions (
  id BIGINT PRIMARY KEY,
  depute_id BIGINT NOT NULL REFERENCES deputes(id),
  commission_id BIGINT REFERENCES commissions(id),
  type TEXT NOT NULL CHECK (type IN ('seance', 'commission')),
  date_intervention TIMESTAMPTZ,
  titre TEXT,
  contenu TEXT,
  nombre_mots INTEGER,
  source_url TEXT,
  source_id TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table de liaison : une intervention peut avoir plusieurs thématiques,
-- et une thématique peut être liée à plusieurs interventions.
CREATE TABLE intervention_thematiques (
  intervention_id BIGINT NOT NULL REFERENCES interventions(id) ON DELETE CASCADE,
  thematique_id BIGINT NOT NULL REFERENCES thematiques(id) ON DELETE CASCADE,
  methode_classement TEXT NOT NULL DEFAULT 'a_valider',
  confiance NUMERIC(4,3),
  PRIMARY KEY (intervention_id, thematique_id)
);

CREATE INDEX idx_interventions_depute_date ON interventions(depute_id, date_intervention);
CREATE INDEX idx_interventions_type_date ON interventions(type, date_intervention);
CREATE INDEX idx_intervention_thematiques_theme ON intervention_thematiques(thematique_id);
