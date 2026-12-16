-- 0001 · Repositorio (E02-T01, §12, §20.2, ADR 0001, ADR 0004).
--
-- `registro` es la fuente de verdad: una fila por cada `aplicar` que acepta el guardián, escrita con
-- un solo INSERT. Las demás tablas son proyecciones del registro; cada fila guarda la `secuencia`
-- de la entrada que la produjo. Nada se borra (§2-7): ninguna tabla admite DELETE.
-- Las fechas llegan como parámetro desde el reloj inyectado: la base nunca pone la hora.

CREATE TABLE registro (
  proyecto_id TEXT NOT NULL,
  secuencia INTEGER NOT NULL CHECK (secuencia >= 1),
  entrada_id TEXT NOT NULL UNIQUE,
  fecha TEXT NOT NULL,
  rol TEXT NOT NULL,
  tipo TEXT NOT NULL,
  aprobacion TEXT CHECK (aprobacion IS NULL OR json_valid(aprobacion)),
  solicitud TEXT,
  decision TEXT,
  carga TEXT NOT NULL CHECK (json_valid(carga)),
  PRIMARY KEY (proyecto_id, secuencia)
);

-- Los triggers BEFORE INSERT cierran la puerta de la resolución de conflictos por reemplazo, que
-- borra la fila vieja sin disparar los triggers de UPDATE ni de DELETE.
CREATE TRIGGER registro_sin_reemplazo BEFORE INSERT ON registro
WHEN EXISTS (SELECT 1 FROM registro
              WHERE (proyecto_id = NEW.proyecto_id AND secuencia = NEW.secuencia)
                 OR entrada_id = NEW.entrada_id)
BEGIN
  SELECT RAISE(ABORT, 'registro inmutable: la entrada ya existe');
END;

CREATE TRIGGER registro_sin_update BEFORE UPDATE ON registro
BEGIN
  SELECT RAISE(ABORT, 'registro inmutable: no se modifica');
END;

CREATE TRIGGER registro_sin_delete BEFORE DELETE ON registro
BEGIN
  SELECT RAISE(ABORT, 'registro inmutable: no se borra');
END;

CREATE TABLE proyeccion_hasta (
  proyecto_id TEXT PRIMARY KEY,
  secuencia INTEGER NOT NULL CHECK (secuencia >= 0)
);

CREATE TRIGGER proyeccion_hasta_sin_reemplazo BEFORE INSERT ON proyeccion_hasta
WHEN EXISTS (SELECT 1 FROM proyeccion_hasta
              WHERE proyecto_id = NEW.proyecto_id AND secuencia > NEW.secuencia)
BEGIN
  SELECT RAISE(ABORT, 'la proyección no retrocede');
END;

CREATE TRIGGER proyeccion_hasta_sin_delete BEFORE DELETE ON proyeccion_hasta
BEGIN
  SELECT RAISE(ABORT, 'nada se borra');
END;

CREATE TRIGGER proyeccion_hasta_no_retrocede BEFORE UPDATE ON proyeccion_hasta
WHEN NEW.secuencia < OLD.secuencia OR NEW.proyecto_id <> OLD.proyecto_id
BEGIN
  SELECT RAISE(ABORT, 'la proyección no retrocede');
END;

CREATE TABLE proyectos (
  proyecto_id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  creado TEXT NOT NULL,
  secuencia INTEGER NOT NULL
);

CREATE TRIGGER proyectos_sin_delete BEFORE DELETE ON proyectos
BEGIN
  SELECT RAISE(ABORT, 'nada se borra');
END;

CREATE TABLE ficha (
  proyecto_id TEXT PRIMARY KEY,
  datos TEXT NOT NULL CHECK (json_valid(datos)),
  version INTEGER NOT NULL CHECK (version >= 1),
  actualizado TEXT NOT NULL,
  secuencia INTEGER NOT NULL
);

CREATE TRIGGER ficha_sin_delete BEFORE DELETE ON ficha
BEGIN
  SELECT RAISE(ABORT, 'nada se borra');
END;

-- `clave` es el nombre normalizado (`normalizarNombre`, E01-T05): único por proyecto.
CREATE TABLE interesados (
  proyecto_id TEXT NOT NULL,
  clave TEXT NOT NULL,
  datos TEXT NOT NULL CHECK (json_valid(datos)),
  secuencia INTEGER NOT NULL,
  PRIMARY KEY (proyecto_id, clave)
);

CREATE TRIGGER interesados_sin_delete BEFORE DELETE ON interesados
BEGIN
  SELECT RAISE(ABORT, 'nada se borra');
END;

-- Una fila por versión de cada elemento (§12.2): una versión no cambia; la siguiente es otra fila.
-- `tipo` y `estado` son copias de `datos` para filtrar; manda `datos`.
CREATE TABLE elementos (
  proyecto_id TEXT NOT NULL,
  id TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version >= 1),
  tipo TEXT NOT NULL,
  estado TEXT NOT NULL,
  datos TEXT NOT NULL CHECK (json_valid(datos)),
  secuencia INTEGER NOT NULL,
  PRIMARY KEY (proyecto_id, id, version)
);

CREATE INDEX elementos_por_tipo ON elementos (proyecto_id, tipo, estado);

-- Una versión que ya existe no se reescribe: el INSERT se ignora (el almacén compara los datos).
CREATE TRIGGER elementos_sin_reemplazo BEFORE INSERT ON elementos
WHEN EXISTS (SELECT 1 FROM elementos
              WHERE proyecto_id = NEW.proyecto_id AND id = NEW.id AND version = NEW.version)
BEGIN
  SELECT RAISE(IGNORE);
END;

CREATE TRIGGER elementos_sin_update BEFORE UPDATE ON elementos
BEGIN
  SELECT RAISE(ABORT, 'una versión de un elemento no se modifica: se agrega otra');
END;

CREATE TRIGGER elementos_sin_delete BEFORE DELETE ON elementos
BEGIN
  SELECT RAISE(ABORT, 'nada se borra: el elemento pasa a obsoleto o rechazado');
END;

-- Cada relación se guarda una vez (§12.5). Deja de regir cerrando `hasta_secuencia`; nunca se
-- borra, para poder ver el repositorio tal como estaba (E02-T05).
CREATE TABLE relaciones (
  proyecto_id TEXT NOT NULL,
  origen TEXT NOT NULL,
  tipo TEXT NOT NULL,
  destino TEXT NOT NULL,
  desde_secuencia INTEGER NOT NULL,
  hasta_secuencia INTEGER CHECK (hasta_secuencia IS NULL OR hasta_secuencia > desde_secuencia),
  PRIMARY KEY (proyecto_id, origen, tipo, destino, desde_secuencia)
);

CREATE INDEX relaciones_por_destino ON relaciones (proyecto_id, destino);

-- Una relación rige una sola vez a la vez (§12.5).
CREATE UNIQUE INDEX relaciones_una_abierta ON relaciones (proyecto_id, origen, tipo, destino)
WHERE hasta_secuencia IS NULL;

CREATE TRIGGER relaciones_sin_reemplazo BEFORE INSERT ON relaciones
WHEN EXISTS (SELECT 1 FROM relaciones
              WHERE proyecto_id = NEW.proyecto_id AND origen = NEW.origen
                AND tipo = NEW.tipo AND destino = NEW.destino
                AND (desde_secuencia = NEW.desde_secuencia
                     OR (hasta_secuencia IS NULL AND NEW.hasta_secuencia IS NULL)))
BEGIN
  SELECT RAISE(ABORT, 'la relación ya está registrada');
END;

CREATE TRIGGER relaciones_sin_delete BEFORE DELETE ON relaciones
BEGIN
  SELECT RAISE(ABORT, 'nada se borra: la relación se cierra');
END;

CREATE TRIGGER relaciones_solo_cierre BEFORE UPDATE ON relaciones
WHEN OLD.hasta_secuencia IS NOT NULL
  OR NEW.hasta_secuencia IS NULL
  OR NEW.proyecto_id <> OLD.proyecto_id
  OR NEW.origen <> OLD.origen
  OR NEW.tipo <> OLD.tipo
  OR NEW.destino <> OLD.destino
  OR NEW.desde_secuencia <> OLD.desde_secuencia
BEGIN
  SELECT RAISE(ABORT, 'una relación solo se cierra, una vez');
END;
