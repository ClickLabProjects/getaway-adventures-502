# Getaway Adventures 502: cómo trabajamos con IA

Sitio de reservaciones de tours. Arquitectura aprobada en `docs/arquitectura/backend-propio-aws.md`:
monorepo con frontend React (`apps/web`), API **NestJS** (`apps/api`), contratos compartidos (`packages/contratos`),
migraciones SQL con dbmate (`db/migrations`) e infraestructura Terraform (`infra/`). PostgreSQL: Supabase como base
de dev; AWS Lightsail en producción. Login con Cognito. El código en `src/` y `supabase/` es la versión anterior
(BaaS) y se va retirando por pasos.
El proyecto ya está vendido y va a producción. La revisión previa está en `docs/revision-pre-produccion.md`.

## Roles

La sesión principal (Opus) es el **líder técnico**. Su trabajo es pensar, dividir, revisar y decidir.
**No escribe código de más de unas pocas líneas.** El código lo escriben los agentes programadores, que usan
modelos más baratos. Así se ahorran tokens de Opus.

| Agente | Modelo | Para qué |
|---|---|---|
| `dev-backend` | Sonnet | API NestJS, migraciones SQL (dbmate), triggers, Terraform |
| `dev-frontend` | Sonnet | Páginas, componentes, CSS, i18n, panel admin |
| `dev-pruebas` | Sonnet | pgTAP, integración y autorización de la API, Vitest, Playwright, CI |
| `dev-mecanico` | Haiku | Cambios repetitivos que ya están especificados al detalle |
| `product-owner` | Opus | Define el producto: módulos, roles, historias, reglas y fases (escribe solo en `docs/producto/`) |
| `arquitecto` | Opus | Diseño, estructura y capas, escalabilidad (solo lectura) |
| `seguridad` | Opus | RLS, funciones `security definer`, datos personales (solo lectura) |
| `revisor` | Opus | Verifica los hallazgos de los demás y la cobertura (solo lectura) |
| `calidad` | Sonnet | Bugs y plan de pruebas (solo lectura) |
| `ux-diseno` | Sonnet | Móvil, accesibilidad, idiomas (solo lectura) |
| `despliegue` | Sonnet | CI/CD, migraciones, respaldos (solo lectura) |

## Flujo de cada funcionalidad

0. **Producto:** toda funcionalidad nueva parte de `docs/producto/`. Si no está definida ahí, primero pasa por el
   `product-owner`, que trabaja por rondas: entrega un borrador y preguntas, el dueño responde y el agente actualiza.
   Las decisiones de negocio las toma el dueño o el cliente, nunca un agente.
1. **Diseño:** para algo nuevo o que toca varias capas, primero el `arquitecto` propone a partir de `docs/producto/`.
   El líder decide.
2. **Encargos:** el líder parte el trabajo en tareas pequeñas, cada una para un agente, con el formato de abajo.
3. **Programar:** se lanzan los `dev-*`.
   - Si dos tareas tocan archivos distintos, van en paralelo y cada una con `isolation: "worktree"`.
   - Si tocan los mismos archivos, van una detrás de otra.
4. **Pruebas:** `dev-pruebas` cubre el comportamiento nuevo. Nada se integra con pruebas en rojo.
5. **Revisión:** el líder lee los reportes y el `git diff --stat`, y abre solo lo que tenga riesgo.
   - Si el cambio toca SQL, RLS, dinero o datos personales, pasa por `seguridad`.
   - Si es grande, pasa por `revisor`.
6. **Integrar:** el líder hace el commit en una rama de trabajo, la sube y abre un PR **hacia `dev`**.

## Ramas y ambientes

| Rama | Ambiente | Quién la toca |
|---|---|---|
| `main` | Producción | **Nadie desde la IA.** Solo recibe `dev` cuando todo está listo, con un merge manual de una persona (CODEOWNERS: DieDiaz o Mynor454). |
| `dev` | Pruebas (Pages en `/dev/`, puede usar su propia base de datos con las variables `*_DEV`) | Recibe los PRs de las ramas de trabajo. |
| ramas de trabajo | Local | Se crean desde `dev` actualizado y vuelven a `dev` por PR. |

- Antes de empezar: `git switch dev && git pull`, y luego `git switch -c <tipo>/<descripcion>`.
  Tipos: `feat/`, `fix/`, `docs/`, `chore/`, `test/`. Ejemplo: `fix/csv-formulas`.
- Una rama por funcionalidad o corrección; los PRs van siempre con base `dev`.
- Ningún agente ni herramienta (Claude Code, Kiro u otra) hace push, merge ni PR hacia `main`, ni cambia la
  configuración de ramas o de Pages.
- Los agentes `dev-*` no hacen commits ni push: eso lo hace el líder después de revisar.

## Formato del encargo (obligatorio)

```
OBJETIVO: qué debe quedar funcionando, en una o dos frases.
CONTEXTO: decisiones ya tomadas y por qué (lo mínimo para no explorar el repo).
ARCHIVOS: los que puede crear o modificar. Cualquier otro, prohibido.
NO HACER: lo que queda fuera de esta tarea.
TERMINADO CUANDO: comprobaciones concretas (pruebas que pasan, comando, comportamiento).
```

Un buen encargo ahorra más tokens que cualquier modelo barato. Si el agente tiene que explorar el proyecto para
entender qué hacer, el encargo estaba incompleto.

## Reglas de seguridad

- Ningún agente ejecuta `npm run db:*`, `make-admin`, `dbmate` contra bases remotas, `terraform apply` ni
  despliegues. Los agentes solo usan Postgres local en Docker. Esos pasos los hace una persona o el CI aprobado.
- Nadie lee ni muestra `.env`.
- Las reglas de dinero, cupo y permisos viven en la API (transacciones) y en SQL (constraints y triggers), nunca solo en React.
- Las migraciones ya aplicadas no se editan: siempre se crea una nueva en `db/migrations/`.

## Seguimiento de agentes y modelos

`node .claude/scripts/uso-agentes.mjs` lista cada agente de la sesión más reciente con su modelo real, sus tokens y
su estado. Para todas las sesiones del proyecto, agrega `--todas`.

Claude Code vigila `.claude/agents/`. Los agentes nuevos y los cambios de `model:` se aplican solos, sin reiniciar,
pero tardan unos segundos: el agente que se lance justo después de editar todavía puede salir con la configuración
anterior. Con el script se verifica qué modelo usó realmente cada agente.

El modelo se decide en este orden (gana el primero que exista):
1. El parámetro `model` que el líder pasa al lanzar el agente.
2. El campo `model:` del archivo del agente.
3. La variable `CLAUDE_CODE_SUBAGENT_MODEL`.
4. El modelo de la sesión.

El líder no pasa `model` al lanzar un agente, salvo que quiera cambiarlo a propósito para esa tarea.
