-- Datos de ejemplo SOLO para desarrollo local (db:local:seed). No destructivo.
-- Se corre como el superusuario local (ga_dev), DESPUÉS del catálogo real (db/datos/catalogo-tours.sql), que
-- carga los 7 tours y sus salidas. El catálogo se manda primero por la misma entrada de psql:
--   npm run db:local:seed  (concatena el catálogo con -v actualizar_tours=1 y este archivo hacia psql)
-- (psql lee de stdin dentro del contenedor, por eso no se usa \ir). Aquí solo va lo exclusivo de desarrollo.
-- Re-ejecutable: on conflict do nothing. Datos ficticios; sin datos personales reales.

-- Actor de auditoría de este script (sesión de psql)
select set_config('ga.actor', 'sistema:seed-local', false);

-- Promoción de ejemplo (código ficticio)
insert into ga.promociones (titulo, descripcion, codigo, descuento_pct, titulo_en, descripcion_en, aplica_todos)
values ('Promo de ejemplo 10%', 'Descuento de prueba para desarrollo.', 'EJEMPLO10', 10,
        'Sample 10% promo', 'Test discount for development.', true)
on conflict (codigo) do nothing;

-- Usuarios del panel SOLO locales, para AUTH_MODO=dev (token "dev.<cognito_sub>"). Re-ejecutable.
insert into ga.usuarios_panel (cognito_sub, email, rol, activo) values
  ('dev-dueno',    'dev-dueno@ejemplo.invalid',    'dueno',    true),
  ('dev-admin',    'dev-admin@ejemplo.invalid',    'admin',    true),
  ('dev-personal', 'dev-personal@ejemplo.invalid', 'personal', true),
  ('dev-guia',     'dev-guia@ejemplo.invalid',     'guia',     true)
on conflict (cognito_sub) do update set rol = excluded.rol, activo = true;
