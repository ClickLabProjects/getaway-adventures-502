# Historias · POL · Contenido y políticas

El equipo prepara un borrador en español e inglés y la agencia lo aprueba (D-64). Aquí se define dónde y cómo aparece.

### H-POL-1: política de cancelación visible
Como visitante quiero leer la política de cancelación antes de reservar.
Criterios de aceptación:
- Dado el formulario de reserva, cuando lo veo, entonces hay un resumen de 2-3 líneas y un enlace a la política completa, en mi idioma: cambios y cancelaciones hasta 48 h antes; si la agencia cancela por clima, reembolso del 100 %; si el tour ya empezó, el clima no da derecho a devolución (R27).
- Dado el comprobante (H-NOT-2), cuando lo leo, entonces incluye el mismo resumen.
- Dado la política completa, cuando la leo, entonces dice qué se devuelve si cancelo con 48 h o más y con menos (A-4) y que aplica igual a todos los tours.
- Dado que la agencia cambia la política, cuando la publica, entonces las reservas anteriores conservan la versión que aceptaron (R28).
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO] (D-54) · montos [PROPUESTA] (A-4)

### H-POL-2: forma de pago visible
Como visitante quiero saber cómo pago y cuánto de anticipo.
Criterios de aceptación:
- Dado la portada ("Cómo reservar") y el formulario, cuando los veo, entonces explican: reservas sin pagar, la agencia confirma el cupo en horario de atención, luego pide el anticipo (el % de cada tour se ve en su página), el saldo el día del tour antes de salir; formas de pago aceptadas; dólares al tipo de cambio del día (R30-R34).
- Dado el texto actual "No se cobra nada ahora. Confirmamos el pago contigo directamente.", cuando se publica la Fase 1, entonces ya no aparece.
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO] (D-43, D-51; % por tour D-67) · 25 % por confirmar (P-32)

### H-POL-3: aviso de privacidad
Como visitante quiero saber qué hacen con mis datos.
Criterios de aceptación:
- Dado el pie de página y el formulario, cuando hago clic en "Privacidad", entonces veo una página EN/ES con: quién es responsable (razón social, NIT y dirección, A-9 d), qué datos se piden, para qué, cuánto tiempo se guardan (reservas 5 años; datos de promociones 3 años sin reservar, R41), con quién se comparten y cómo pedir el borrado o darse de baja.
- Dado el enlace directo a la página, cuando lo abro sin pasar por la portada, entonces carga bien (D-21).
- Dado el aviso, cuando lo leo, entonces menciona a los proveedores que tratan datos: Amazon Web Services (servidor, correo, inicio de sesión del panel) y Cloudflare (verificación anti-robots).
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO por defecto] (plazos, D-61) / [DECIDIDO] (enlace directo, D-21) · datos legales [PROPUESTA] (A-9 d)

### H-POL-4: términos y condiciones
Como agencia quiero que el turista acepte condiciones de participación (riesgos, requisitos físicos, menores, clima).
Criterios de aceptación:
- Dado el formulario, cuando reservo, entonces la casilla obligatoria de H-RES-8 enlaza a términos, cancelación y privacidad.
- Dado los términos, cuando los leo, entonces incluyen que el tour puede no cumplir las expectativas por el clima una vez iniciado, sin devolución (D-54), y la edad mínima del acompañante en ATV cuando la agencia la defina (A-7 c, aplazada, D-72).
Fase: 1 · Prioridad: debe · Estado: [PROPUESTA]

### H-POL-5: editar textos de políticas sin programador
Como administrador quiero actualizar las políticas desde el panel en EN y ES.
Criterios de aceptación:
- Dado el panel, cuando edito la política de cancelación y publico, entonces el sitio la muestra y queda registrada una nueva versión con fecha.
- Dado que dejo vacía la versión en inglés, cuando publico, entonces se pide completarla (las políticas no deben mostrarse a medio traducir).
Fase: 2 · Prioridad: debería · Estado: [PROPUESTA] (en Fase 1 los textos los carga el equipo técnico)

### H-POL-6: información práctica por tour
Como visitante quiero saber qué llevar, nivel de dificultad, edad mínima y requisitos.
Criterios de aceptación:
- Dado Acatenango, cuando veo su página, entonces aparece "Qué llevar", "Dificultad" y "Edad mínima" en mi idioma.
- Dado un tour sin esa información, cuando lo veo, entonces esas secciones no aparecen vacías.
Fase: 2 · Prioridad: debería · Estado: [PROPUESTA]

### H-POL-7: preguntas frecuentes
Como visitante quiero respuestas a dudas comunes sin escribir por WhatsApp.
Criterios de aceptación:
- Dado la página de preguntas frecuentes, cuando la abro, entonces veo las preguntas en mi idioma agrupadas por tema.
Fase: 2 · Prioridad: podría · Estado: [PROPUESTA]
