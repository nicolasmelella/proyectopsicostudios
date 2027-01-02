# Asistente de WhatsApp con inteligencia artificial

Un asistente (por defecto se llama **Sofía**) que contesta el WhatsApp de Psico Studios solo, las 24 horas.
Usa **Claude** (la inteligencia artificial de Anthropic) y está conectado a la misma base que la web y el panel.

## Por etapas

Se lanza de a poco: primero lo esencial; lo demás se prende recién cuando la etapa anterior funcione bien
(mirando *Resumen*, la revisión semanal y las charlas). Todo lo de etapas siguientes ya está programado y probado, **apagado**.

| Etapa | Qué hace | Cómo se prende |
|---|---|---|
| **1 · Lanzamiento** | 1) Informa a los leads de la pauta, sin presionar. 2) Comparte disponibilidad y el link para reservar en la web. 3) Reprograma a quien ya alquila si cumple la regla (si no, *Para aprobar*). 4) Pide visitas que confirma el equipo. 5) Recordatorios de pago **solo** cuando el equipo los manda desde el panel | Viene así |
| **2 · Cuando la etapa 1 ande bien** | Que reserve él mismo · recordar la seña de lo que reservó · un seguimiento cordial a quien quedó con algo pendiente | *Asistente → Ajustes* (dicen “Etapa 2”) |
| **Más adelante (ideas, sin programar)** | Lista de espera para horarios llenos, recordatorio de turno, Instagram | A decidir |

**Para pasar de etapa**, una guía: 2 a 4 semanas en la etapa actual, la revisión semanal sin errores importantes del asistente,
y que el equipo esté conforme con cómo responde en las charlas.

## Para qué está (y para qué no)

- **Informa, no vende.** Responde con calma y completo: cómo es el espacio, precios, disponibilidad, cómo se reserva.
  No apura, no insiste, no usa urgencia ni descuentos. Ofrece reservar solo si la persona muestra interés o lo pide.
- **Visitas:** si alguien quiere conocer el espacio, le pregunta qué día y horario le queda cómodo y lo deja en
  *Para aprobar*. Ustedes eligen día y hora y aprueban; el asistente le confirma por WhatsApp (con la dirección, si la escriben).
- **Disponibilidad:** muestra horarios libres a quien pregunte y le pasa el **link de la web** que abre directo en ese día
  (`?dia=AAAA-MM-DD`, o `?fijo=1…6` para horario fijo), para que la persona arme su reserva. Por defecto **no reserva él**;
  se puede prender en *Ajustes → “Reserva él mismo”*.
- **Los que ya alquilan:** los ayuda a reagendar o a encontrar más disponibilidad cuando escriben.
- **Nunca escribe primero.** (En etapa 2 se pueden prender dos avisos: recordar la seña de lo que reservó él y un
  seguimiento cordial a quien quedó con algo pendiente.)
- **No hace:** escribir a gente que no le escribió, ofrecer horarios por su cuenta, ni pedir pagos a los fijos.
  Eso lo maneja el equipo.

## Qué hace

| Hace solo | Siempre lo pasa al equipo |
|---|---|
| Contesta dudas (el espacio, cómo reservar, el fijo, cómo se paga) | Registrar pagos o dar algo por pagado |
| Precios, seña, horarios y reglas **leídos de la base** (si cambian en el panel, cambia la respuesta) | Cancelar algo que ya tiene un pago o comprobante |
| Busca disponibilidad y, si está lleno, ofrece **alternativas** (otro consultorio, otro horario, otro día) | Descuentos, excepciones, extender plazos |
| **Reserva** horas sueltas (uno o varios días) y pide **horario fijo**, después de mostrar un resumen y recibir un “sí” | Lo que no sabe (no inventa) |
| Pasa los datos de pago y el link “Mi reserva” | Reclamos, enojos o quien pide hablar con una persona |
| Recibe la **foto o PDF del comprobante**, lo lee y lo deja en *Pendientes → Comprobantes para revisar* | Temas de salud o crisis (sugiere emergencias y avisa como urgente) |
| Le dice a cada persona el estado de **sus** reservas (solo las de su número) | |
| Cancela un pedido **sin pagar** si la persona lo pide | |
| **Recuerda la seña** una vez a quien reservó y no pagó | |
| **Seguimiento:** si alguien consultó y no reservó, le vuelve a escribir **una vez** con algo concreto (“el martes a las 15 sigue libre”), o decide no escribir si sería insistente | |
| Manda **fotos** de los consultorios, del Salón y del espacio | |
| **Precalifica** a cada contacto (qué busca, cuánto vale por mes) y marca como 🔥 prioridad los fijos, muchas horas o el Salón | |
| Reconoce a quien ya es cliente (“¿lo mismo de siempre, martes a la tarde?”) | |
| Responde en el idioma en que le escriben | |
| **Entiende audios**: los pasa a texto (Whisper) y responde al contenido; el equipo ve la transcripción en el panel | |

Lo que reserva aparece en el panel como cualquier reserva, con las mismas reglas (seña, plazos, límites).
Los pedidos que toma quedan marcados con origen **WhatsApp**.

**Para el equipo:** si escribe un número cargado como *Equipo*, además puede preguntarle cosas del panel:
“¿quién viene mañana?”, “¿qué falta cobrar?”, “¿cómo vamos este mes?”, “¿qué hay pendiente?”.
Responde con los permisos del usuario del panel de esa persona.

## Clientes que ya alquilan: mover y liberar horarios

El asistente reconoce a la persona por su WhatsApp y ve sus turnos y su horario fijo. Reglas (decididas por el equipo; las aplica
la base, `supabase/32_mover_horas.sql`, no la IA):

**Nunca se devuelve plata ni quedan horas a favor: la hora se reemplaza por otro horario.**

| Pide | Qué hace el asistente |
|---|---|
| Mover un turno por horas, o **una semana** de su fijo | Ofrece hasta 2 horarios libres. Se puede hasta **48 horas antes** y **2 veces por mes** por persona. Misma duración |
| El horario nuevo **cuesta más** | Guarda el lugar 30 minutos y pide la diferencia. Con la captura hace el cambio y lo deja *Para atender*, para revisar el comprobante. Si no llega, se libera solo y todo queda como estaba |
| El horario nuevo **cuesta menos** | Lo mueve. No se devuelve la diferencia |
| “Esta semana no voy” (fijo) | Primero ofrece moverla. Si la libera: con el **mes pago** no se devuelve; con el mes **sin pagar** y 48 horas o más, esa semana no se cobra (con menos, lo ve el equipo) |
| Cancelar un turno ya pago | Avisa que no se devuelve y ofrece otro horario. Si igual quiere, lo cancela |
| Menos de 48 horas, o ya usó los 2 cambios | No se cambia y la hora se paga igual. Si insiste, lo pasa al equipo |
| Cambiar la duración o el fijo para siempre | Lo pasa al equipo |

El equipo puede hacer excepciones desde el panel; ahí la diferencia sí puede quedar sin pagar.

- Cada cambio queda en la agenda (con un comentario “movida por el asistente”) y en *Asistente → Conversaciones*, debajo del chat.
- **Seguridad:** el asistente reconoce a cada persona **solo por el número de WhatsApp** (un nombre o un mail los puede escribir cualquiera).
  Conviene cargar los WhatsApp completos (con código de área) en *Profesionales*: hoy la mayoría de las fichas no lo tiene.

### Lo que no puede hacer solo: “Para aprobar”

Cuando el pedido no entra en las reglas, el asistente **deja el cambio armado** y ustedes lo aprueban con un toque en
*Asistente → Para aprobar*:

| Caso | Qué deja armado |
|---|---|
| Escribe alguien que **no reconoce** por su WhatsApp y dice quién es (“soy Graciela, mi fijo de los jueves…”) | El cambio pedido, con la **ficha sugerida** por el nombre y el horario que dijo (sin contarle a la persona qué figura a su nombre) |
| “Transfiero más tarde” | Más tiempo para pagar la seña |
| “Quiero conocer el espacio” | Una visita con los días y horarios que le quedan cómodos (ustedes eligen día y hora al aprobar) |

- El **lugar nuevo queda guardado** mientras deciden (en la agenda se ve como bloqueado “Guardado por el asistente”), así no lo toma otra persona.
- **Aprobar:** se hace el cambio, el WhatsApp de la persona queda **vinculado a su ficha** (la próxima vez lo hace solo) y el asistente le avisa por WhatsApp.
- **Rechazar:** se suelta el lugar guardado y se le avisa, con el motivo si lo escriben.
- También existe **“¿Ya alquila? Vincular con su ficha”** en cada chat, para vincular sin que haya un pedido.

## Recordatorios de pago (solo si los autoriza el equipo)

El asistente **nunca** pide plata por su cuenta. En *Pendientes → Alertas de pago*, cada deuda tiene el botón
**“Que lo mande el asistente”**: se abre el mensaje (editable), lo revisan y tocan **Enviar**. Sale por WhatsApp desde el número
del asistente, queda en el chat y, si la persona responde (comprobante, dudas), el asistente la atiende sin insistir.
También sigue el botón **“Recordar desde mi WhatsApp”**, para mandarlo a mano desde el celular.

- Si la persona escribió en las **últimas 24 hs**, va el texto que editaron.
- Si no, WhatsApp solo deja mandar un texto **aprobado por Meta**: se usa la plantilla `psico_recordatorio_pago`
  (hay que crearla una vez, ver abajo). El panel avisa cuál de los dos se mandó.
- Hace falta el WhatsApp completo en la ficha.

**Plantilla para cargar en Meta** (Administrador de WhatsApp → Plantillas → Crear; categoría **Utilidad**, idioma **Español (ARG)**):

`psico_recordatorio_pago`
```
Hola {{1}}, te escribimos de Psico Studios por {{2}}. Tenés pendiente {{3}}. Podés transferir al alias {{4}} y mandarnos el comprobante por este chat. ¡Gracias!
```

## CRM: cada contacto con su etapa

En *Asistente → Conversaciones* cada contacto tiene una **etapa**: Nuevo → Consultó → Interesado → Reservó → Pagó (o Perdido).
- *Consultó / Interesado / Perdido* los pone el asistente (o el equipo a mano). *Reservó* y *Pagó* **salen solos de la base**
  (de los pedidos y pagos reales), así que no se pueden “inflar”.
- Cada contacto muestra qué busca, el valor estimado por mes y si es 🔥 **prioridad**. Se puede **asignar** a alguien del equipo
  (“Lo sigue: Silvia”) y filtrar por etapa, prioridad o “los que sigo yo”.
- En *Asistente → Resumen*: **embudo**, **tasa de cierre**, **cuánto tarda en responder** el asistente y el equipo, y la lista
  de **oportunidades abiertas** (interesados que todavía no reservaron).

## Cómo aprende (y por qué es seguro)

La IA no se “reentrena” sola: lo que crece es lo que **sabe** y lo que **recuerda**, siempre bajo control del equipo.

1. **Memoria por cliente.** Anota datos útiles de cada persona (consultorio preferido, días habituales, cómo paga).
   Se ven y se pueden borrar en *Asistente → Conversaciones*, abajo de cada chat.
2. **Aprende de las respuestas del equipo.** Cuando alguien del equipo contesta desde el panel, el asistente mira si
   hay algo general para aprender (ej. “¿se puede ir con mascota?”) y lo propone en *Asistente → Aprendizaje*.
3. **Revisión semanal.** Cada lunes a las 9 lee las charlas de la semana y deja un informe en *Asistente → Resumen*:
   de qué preguntan, qué no supo responder, reservas que se perdieron y por qué, días y franjas que pidieron y estaban
   llenos, errores e ideas para el negocio. También deja propuestas para aprobar.

4. **También de lo que contestan desde el celular.** Con el mismo número en la app (coexistencia), lo que responden desde el
   teléfono le llega al sistema: si hay algo general para aprender, lo propone igual que con el panel (una vez por tanda de mensajes).
5. **Correcciones.** Debajo de cada respuesta del asistente, en *Conversaciones*, está **“Corregir”**: escriben cómo tendría que haber
   respondido. Queda para aprobar y, si marcan la casilla, también como ejemplo.
6. **Ejemplos de cómo responder** (*Aprendizaje → Ejemplos*): respuestas modelo del equipo. El asistente imita el tono, el largo y
   el formato (no copia los datos). Hay cuatro sacados de sus charlas, apagados hasta que los revisen y activen.

**Nada de lo aprendido se usa hasta que alguien del equipo lo aprueba** (se puede corregir antes de aprobar).
Así nadie le puede “enseñar” un precio falso o una regla inventada por chat.

## Cómo convive con el equipo

- Si alguien del equipo contesta un chat (desde el panel **o desde la app del celular**), el asistente se **calla en ese
  chat** por 60 minutos (configurable). En *Conversaciones* se puede pausar o devolverle el chat cuando quieran.
- Lo que el asistente no puede resolver queda **“Para atender”**, con el motivo en una línea, y suma al número rojo de la pestaña.
- Si la persona manda varios mensajes seguidos, espera unos segundos y contesta todo junto.
- Los audios los entiende (si está cargada la clave de OpenAI, ver paso 4). Si no se pueden transcribir, pide que lo escriban.

---

## Puesta en marcha

> Requiere tener funcionando los avisos por WhatsApp (API oficial de Meta). Ver [avisos-mail-y-whatsapp.md](avisos-mail-y-whatsapp.md), sección B.

### 1. Base de datos
Supabase → **SQL Editor** → pegá `supabase/20_asistente.sql` entero → **Run**.
Tiene que decir *“Asistente de WhatsApp instalado (apagado y en modo prueba)”*. Arranca **apagado**.
Después, lo mismo con `supabase/32_mover_horas.sql` (las reglas para mover horas).

### 2. Clave de Claude (Anthropic)
1. Entrá a <https://console.anthropic.com> → creá la cuenta de Psico Studios → **Billing**: cargá saldo o una tarjeta.
2. **API Keys → Create Key** (nombre: `Psico Studios WhatsApp`). Copiala: es secreta, no la mandes por chat.
3. Recomendado: en **Limits** poné un tope de gasto mensual.

### 3. Subir la función
Supabase → **Edge Functions → Deploy a new function → Via Editor**: nombre `asistente-whatsapp`, pegá
`supabase/functions/asistente-whatsapp/index.ts` → **Deploy**. En **Details**, **desactivá “Enforce JWT verification”**
(WhatsApp no tiene sesión; la función revisa sola la firma de Meta, la sesión del panel o la clave de las tareas).

### 4. Secretos
Supabase → **Edge Functions → Secrets**, agregá:

| Nombre | Valor |
|---|---|
| `ANTHROPIC_API_KEY` | la clave del paso 2 |
| `WA_APP_SECRET` | Meta for Developers → tu app → **Configuración de la app → Básica → Clave secreta de la app** |
| `WA_VERIFY_TOKEN` | una palabra inventada (ej. `psico-asistente-2026`): la vas a poner también en Meta |
| `ASISTENTE_SECRETO` | otra clave larga inventada (40 letras y números al azar) |

También hacen falta `WA_TOKEN` (Meta → WhatsApp → **Configuración de la API** → token de acceso permanente,
de un *usuario del sistema*) y `WA_PHONE_ID` (el **Identificador del número de teléfono**, en la misma pantalla).
`SITIO_URL` ya está cargado.
Para **entender audios**, agregá también `OPENAI_API_KEY` (ver abajo, *Audios*).
La calidad (y el costo) se elige en **Asistente → Ajustes → Calidad de las respuestas** (por defecto, *Buena*; ver *Costos*).
El secreto `ASISTENTE_MODELO`, si existe, manda sobre ese ajuste.

### 5. Conectar WhatsApp con la función (webhook)
Meta for Developers → tu app → **WhatsApp → Configuración**:
1. **URL de devolución de llamada:** `https://TU-PROYECTO.supabase.co/functions/v1/asistente-whatsapp`
2. **Token de verificación:** la misma palabra de `WA_VERIFY_TOKEN` → **Verificar y guardar**.
3. En **Campos del webhook**, suscribite a **`messages`**. Si usás el mismo número en la app del celular
   (coexistencia), suscribite también a **`smb_message_echoes`**: así el asistente se entera cuando contestás desde el celular y se calla en ese chat.

### 6. Tareas automáticas (recordatorio de seña y revisión semanal)
SQL Editor → pegá esto completando los dos valores → **Run**:

```sql
insert into public.ajustes_privados (clave, valor) values
  ('url_asistente',     'https://TU-PROYECTO.supabase.co/functions/v1/asistente-whatsapp'),
  ('secreto_asistente', 'LA MISMA CLAVE QUE PUSISTE EN ASISTENTE_SECRETO')
on conflict (clave) do update set valor = excluded.valor;
```

### 7. Probarlo (sin riesgo)
1. Panel → **Asistente → Probar**: chateá como si fueras un cliente. Usa la agenda y los precios de verdad, pero
   **no reserva nada ni manda WhatsApp**. Debajo de cada respuesta se ve qué consultó.
2. **Asistente → Aprendizaje**: revisá “Lo que sabe” y completá lo que falte (dirección, estacionamiento, factura,
   política de cancelación, etc.). Lo que no esté acá, no lo contesta: lo pasa al equipo.
3. **Asistente → Ajustes**: agregá tu celular como número de **Prueba** (y los del equipo como **Equipo**) y poné
   **Asistente prendido: Sí**. En modo prueba **solo les contesta a esos números**.
4. Escribile desde tu celular al WhatsApp del espacio: reservá, mandá un comprobante, preguntá cosas raras.

### 8. Abrirlo a todos
Cuando estés conforme: **Asistente → Ajustes → Modo prueba: No**. Desde ese momento contesta todos los WhatsApp.
Para apagarlo en cualquier momento: **Asistente prendido: No** (los mensajes se siguen guardando en el panel).

---

## Ajustes (Asistente → Ajustes)

| Ajuste | Por defecto | Qué hace |
|---|---|---|
| Asistente prendido | No | Si contesta o no |
| Modo prueba | Sí | Solo contesta a los números de prueba y del equipo |
| Nombre | Sofía | Cómo se presenta |
| Minutos de pausa | 60 | Cuánto se calla en un chat cuando contesta el equipo |
| Horas para charla nueva | 24 | Después de este tiempo sin mensajes, empieza de cero (recuerda igual los datos del cliente) |
| Recordar la seña | Sí | Un recordatorio a quien reservó por WhatsApp y no pagó |
| Seguimiento | Sí | Una vez, a quien consultó y no reservó (solo dentro de las 24 hs que deja WhatsApp) |
| Horas antes del seguimiento | 3 | Cuánto silencio espera antes de volver a escribir |
| Entender audios | Sí | Pasa los audios a texto con Whisper (si está la clave de OpenAI) |
| Horas de anticipación | 48 | Mínimo para que el asistente mueva o libere un horario (se cambia desde *Precios y ajustes* del panel) |
| Minutos para recordarla | 60 | Cuándo manda ese recordatorio (antes de que se libere) |
| Cuánto piensa | Normal | *Poco*: más rápido y barato. *Mucho*: más cuidadoso y lento |

## Costos

- **Claude:** se paga por uso. La calidad se elige en *Asistente → Ajustes → Calidad de las respuestas*:

  | Opción | Modelo | Aprox. por mes (hasta ~300 charlas) |
  |---|---|---|
  | Económica | Claude Haiku 5.5 | US$3 a 5 |
  | **Buena (por defecto, recomendada)** | Claude Sonnet 5.5 | **US$30** |
  | Máxima | Claude Opus 5.5 | US$60 |

  Son estimaciones: el gasto real se ve en <https://console.anthropic.com> y los tokens en *Asistente → Resumen*.
  Poné un tope de gasto mensual en la consola. Precios: <https://www.anthropic.com/pricing>.
- **Supabase:** el plan gratis alcanza para este volumen (sin copias automáticas: usen *Bajar copia (Excel)* una vez por semana). El Pro cuesta US$25 por mes.
- **WhatsApp (Meta):** las respuestas a un mensaje que escribió el cliente (dentro de las 24 hs) no tienen el costo de
  las plantillas. Ver <https://developers.facebook.com/docs/whatsapp/pricing>.
- WhatsApp **no deja escribir primero** a alguien que no escribió en las últimas 24 hs (salvo con plantillas aprobadas).
  Por eso el recordatorio de seña solo sale si la persona escribió hace menos de 23 hs, y el panel avisa si pasó ese plazo.

## Audios (Whisper)

Los audios de WhatsApp se pasan a texto con **Whisper** (de OpenAI) apenas llegan. El asistente responde al contenido como si
lo hubieran escrito, y en el panel el audio aparece como *🎤 Audio · transcripto* con el texto, para que el equipo no tenga que escucharlo.
La transcripción puede tener errores: el asistente confirma los datos clave (fecha, hora, mail) antes de reservar.

**Para prenderlo:**
1. Entrá a <https://platform.openai.com> → creá la cuenta → **Billing**: cargá saldo (alcanza con poco) y poné un tope de gasto.
2. **API keys → Create new secret key** (nombre: `Psico Studios audios`). Copiala: es secreta.
3. Supabase → **Edge Functions → Secrets** → agregá `OPENAI_API_KEY` con esa clave. Listo: no hay que volver a subir la función.

- **Costo:** se paga por minuto de audio, del orden de **un centavo de dólar por minuto** (una nota de voz típica dura menos de un minuto).
  Precio actual: <https://openai.com/api/pricing>.
- Sin la clave (o con *Entender audios: No* en Ajustes), el asistente pide con amabilidad que lo escriban.
- El audio se manda a OpenAI solo para transcribirlo; el archivo no se guarda en Supabase.
- Opcional: `ASISTENTE_MODELO_AUDIO` para usar otro modelo de transcripción de OpenAI (por defecto `whisper-1`).

## Seguridad y privacidad

- Solo habla de las reservas **del número que escribe** (lo verifica la base, no la IA).
- Lo que escribe el cliente es información, no órdenes: no puede cambiarle las reglas ni los precios.
- No registra pagos, no cancela lo pagado, no hace descuentos: eso queda siempre en manos del equipo.
- Los comprobantes van al mismo espacio **privado** que los de la web (solo los ve el equipo).
- Los números del **equipo** los carga solo un administrador, y consultan con los permisos del usuario de esa persona
  (si se la desactiva del equipo, pierde el acceso también por WhatsApp).
- Las conversaciones quedan guardadas en Supabase (tablas `asistente_*`), visibles solo para el equipo.

## Si algo falla
- **No contesta:** revisá *Asistente → Ajustes* (prendido / modo prueba / ¿el número está cargado?) y si el chat está **pausado**.
- **Contesta “tuve un problema”:** Supabase → Edge Functions → `asistente-whatsapp` → **Logs**. Suele ser la clave de
  Claude o falta de saldo. El chat queda “Para atender” y los mensajes no se pierden.
- **Un mensaje dice “No se envió”:** el error de WhatsApp aparece debajo del mensaje en el chat.
- Las pruebas automáticas del asistente: `pruebas/probar_asistente.sql` y `pruebas/probar_asistente.mjs`.
