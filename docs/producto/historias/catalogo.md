# Historias · CAT · Catálogo de tours y salidas

Ronda 2b · 2026-12-21: horarios, días, cierres, precios y cupos de la agencia en `tours.md` (D-45 a D-50); cierre a hora
fija del día anterior (D-70, D-71), máximo de personas y % de anticipo por tour (D-67, D-69), hora por salida (D-76).

### H-CAT-1: ver tours en mi idioma
Como visitante quiero ver los tours en inglés o español para entender qué compro.
Criterios de aceptación:
- Dado que entro por primera vez, cuando carga la portada, entonces está en inglés.
- Dado que elijo ES, cuando recargo o abro otro tour, entonces sigue en español.
- Dado un tour sin texto en inglés en un campo, cuando veo la versión EN, entonces se muestra el texto en español.
Fase: 1 · Prioridad: debe · Estado: [ACTUAL]

### H-CAT-2: detalle del tour
Como visitante quiero ver fotos, qué incluye, horario, duración, punto de salida y precio para decidir.
Criterios de aceptación:
- Dado un tour activo, cuando abro su página, entonces veo nombre, destino, duración, punto de salida, horario, descripción, incluye, galería y precio por persona.
- Dado un tour dado de baja, cuando abro su enlace, entonces veo "Tour no encontrado" con enlace a todos los tours.
Fase: 1 · Prioridad: debe · Estado: [ACTUAL]

### H-CAT-3: error de red distinto de "no existe"
Como visitante quiero saber si el problema es mi conexión para reintentar.
Criterios de aceptación:
- Dado que no hay red al abrir un tour, cuando falla la carga, entonces veo "No pudimos cargar, revisa tu conexión" con botón "Reintentar", no "Tour no encontrado" ni "No hay salidas".
- Dado que reintento con red, cuando carga, entonces veo el tour normal.
- Dado que comparto el enlace `/tour/acatenango` por WhatsApp, cuando se genera la vista previa, entonces muestra nombre, foto y descripción del tour, y al abrirlo carga directo (D-21).
Fase: 1 · Prioridad: debe · Estado: [PROPUESTA] (error de red) / [DECIDIDO] (enlace directo, D-21)

### H-CAT-4: punto de encuentro y hora de presentación
Como visitante quiero saber exactamente dónde y a qué hora presentarme.
Criterios de aceptación:
- Dado cualquier tour, cuando veo su página y mi comprobante, entonces aparece "Punto de encuentro: oficina de Getaway Adventures" con la dirección y el enlace de mapa, y "preséntate 15 minutos antes de la salida" con la hora calculada (por ejemplo, Atitlán: 5:15 am).
- Dado la página de un tour, cuando la veo, entonces no aparece la recogida en hotel.
- Dado Pacaya ATV, cuando lo veo, entonces ya no dice "La Parada o Condesa", salvo que la agencia confirme otro punto para ese tour (A-7 d, aplazada por el dueño, D-72). [PROPUESTA]
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO] (oficina, 15 min, D-50) · dirección [PROPUESTA] (A-9 c)

### H-CAT-5: precio por conductor y acompañante en ATV
Como visitante quiero ver claramente el precio por cuatrimoto y por acompañante.
Criterios de aceptación:
- Dado Pueblos en ATV, cuando veo el precio, entonces dice "Q600 por conductor · acompañante Q300" (en EN: "per driver · passenger"), y que cada cuatrimoto lleva como máximo un acompañante.
- Dado Pacaya ATV sin precio de acompañante cargado, cuando lo veo, entonces dice "Q850 por conductor" y "¿vas en pareja? escríbenos", sin inventar un monto.
- Dado un tour no ATV, cuando veo el precio, entonces dice "por persona".
- Dado el Offroad 4x4, cuando veo el precio, entonces dice Q2,250 por persona; si la agencia lo pide (A-6 a), también "≈ USD 300".
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO por defecto] (D-48, D-72) · acompañante de Pacaya aplazado (A-7 a) · USD [PROPUESTA] (A-6)

### H-CAT-6: administrar tours
Como administrador quiero crear, editar, dar de baja y reactivar tours con fotos y versión en inglés.
Criterios de aceptación:
- Dado un tour nuevo con nombre, precio y fotos, cuando lo guardo, entonces aparece en la portada si está activo.
- Dado un tour con reservaciones, cuando intento eliminarlo, entonces no se permite (solo dar de baja).
- Dado que dejo el precio vacío, cuando guardo, entonces se pide un precio (no se guarda Q0).
Fase: 1 · Prioridad: debe · Estado: [ACTUAL] (los dos primeros) / [PROPUESTA] (precio vacío)

### H-CAT-7: administrar salidas y cupo
Como administrador quiero abrir y cerrar fechas, cambiar el cupo y poner precios especiales.
Criterios de aceptación:
- Dado un tour, cuando genero salidas para un rango de fechas, entonces se crean con el cupo indicado sin duplicar las existentes.
- Dado Acatenango, cuando abro el generador, entonces propone cupo 40; Offroad 4x4, 30; los demás, 12 (`tours.md`).
- Dado el Offroad 4x4, cuando genero salidas, entonces el generador propone solo lunes a jueves.
- Dado Pueblos en ATV, cuando genero salidas, entonces se crean dos por día (10:00 y 14:00), cada una con su cupo (H-RES-19).
- Dado una salida con 6 personas reservadas, cuando intento bajar el cupo a 4, entonces se rechaza (R8).
- Dado que cierro una salida con reservas, cuando la cierro, entonces deja de verse en el sitio y el panel me avisa cuántas reservas tiene.
Fase: 1 · Prioridad: debe · Estado: [ACTUAL] (generar con días y cerrar) / [DECIDIDO] (R8 en base; cupos y días D-45, D-47) / [PROPUESTA] (cupo y días sugeridos por tour, aviso)

### H-CAT-8: hora de salida y cierre por tour
Como administrador quiero definir a qué hora sale cada tour y hasta qué hora se puede reservar en línea.
Criterios de aceptación:
- Dado el editor de Acatenango, cuando pongo salida 8:00 y "cierre a hora fija del día anterior: 19:00", entonces el sitio deja de ofrecer cada salida a las 19:00 del día anterior (hora de Guatemala).
- Dado el editor de Atitlán, cuando pongo salida 5:30 y cierre 19:00 del día anterior, entonces se guarda tal cual y cierra a las 19:00 exactas (D-71).
- Dado un tour sin hora fija ni horas de corte propias, cuando se calcula, entonces usa el valor por defecto (12 h, configurable) (R2).
- Dado el editor de un tour, cuando pongo "máximo de personas por reserva en línea: 6" y "anticipo: 30 %", entonces el sitio permite hasta 6 en ese tour y las reservas nuevas guardan 30 %; si los dejo vacíos, usa los valores generales (4 personas, 25 %) (D-67, D-69).
- Dado que pongo un anticipo de 120 % o negativo, cuando guardo, entonces se rechaza (0 a 100).
- Dado un tour sin hora de salida, cuando lo guardo activo, entonces el panel me pide la hora (sin ella el cierre se calcula desde las 00:00).
- Dado que pongo un cierre de más de 168 horas, cuando guardo, entonces se rechaza.
Fase: 1 · Prioridad: debe · Estado: [DECIDIDO] (en base, D-26; valores D-45, D-46; hora fija D-71; máximo y anticipo por tour D-67, D-69) · pantalla [PROPUESTA] · en Fase 1 estos campos los puede cargar el equipo técnico si la pantalla no está lista

### H-CAT-9: tours privados y fechas a pedido
Como visitante quiero pedir una fecha o un tour privado que no aparece.
Criterios de aceptación:
- Dado que no hay fechas, cuando veo el tour, entonces tengo un botón para pedir fecha por WhatsApp con el nombre del tour.
- Dado un formulario de "solicitud de tour privado" [F2], cuando lo envío, entonces la agencia lo recibe y no se aparta cupo.
Fase: 1 (WhatsApp) / 2 (solicitud) · Prioridad: podría · Estado: [ACTUAL] / [PROPUESTA]
