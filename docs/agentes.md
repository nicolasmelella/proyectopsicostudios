# Agentes de IA para el panel (plan)

> Estado: **ningún agente construido.** Hay una demo en pantalla de cobros, costos, mover una hora y control de WhatsApp.

## Orden

1. **Cobros** (el primero)
2. Analista del negocio: informe de los lunes
3. Renovación de fijos: el 20 de cada mes
4. Supervisor de horas (antes "Control de WhatsApp"): cuando haya WhatsApp conectado. A los profesionales los atiende una persona

## Agente de cobros

**Objetivo:** tener un buen seguimiento de las reservas: quién pagó y quién no.

**Decidido:** el resumen se lee en el **panel** y sigue solo eso, quién pagó y quién no.

**Cada mañana** (horario a definir) cruza las reservas con los pagos registrados y arma:

- quién pagó;
- quién debe, cuánto, por qué reserva o fijo y hasta cuándo tiene para pagar;
- quién avisó "Ya transferí" y falta revisar su comprobante;
- el mensaje de WhatsApp listo para cada deudor. Una persona lo aprueba y lo envía.

**No hace solo:** registrar pagos, liberar o cancelar horarios, ni escribirle a un profesional.

## Control semanal de pagos

**Una vez por semana** revisa los turnos que ya se usaron y levanta una alarma por cada profesional que no pagó, con lo que
arrastra de las semanas anteriores. Un fijo entra recién cuando pasó su día límite de pago. Es una cuenta, no usa IA. Está
en la demo: Pendientes → Controles.

## Supervisor de horas (antes "Control de WhatsApp")

Solo supervisa. Avisa arriba de la Agenda y en Pendientes → Controles, y además por mail (Nico y Bianca)
y en el grupo de WhatsApp del equipo. Entiende también horarios fijos.

**Objetivo:** que lo acordado por WhatsApp esté bien cargado y que no se pise ninguna hora.

**Con cada mensaje que entra** (no una vez por día: sería tarde) lee las charlas de la línea de alquileres, arma lo que se acordó y lo compara con el sistema. Avisa en
el panel (Agenda y Pendientes → Controles) cuando una hora prometida:

- se pisa con la de otra persona, o se le prometió a dos;
- no está cargada, o está cargada en otra hora o consultorio;
- se canceló o se movió y sigue ocupando el lugar.

**Cuándo cuenta como confirmada:** recién cuando mandan el comprobante por el chat. Sin comprobante no avisa. Que la
plata haya entrado lo mira una persona.

**No hace solo:** responder mensajes, cargar, mover ni cancelar reservas. Los pagos se controlan en "Quién pagó".

La IA solo lee la charla; la comparación la hace el sistema (`web/js/control-whatsapp.js`). Como puede leer mal, cada
aviso muestra la charla y se puede descartar. Hoy es una demo con charlas inventadas y no aparece en el panel real.

**Ojo con el grupo:** según Meta, mandar a grupos por la vía oficial pide una cuenta de empresa oficial (OBA) y no funciona con
números que usan la app WhatsApp Business. Si no se puede, el mismo aviso va por chat a cada uno.

**Falta para hacerlo de verdad:** conectar WhatsApp, guardar las charlas con acceso solo del equipo, y avisarles a los
profesionales que esa línea se revisa.

## Agente de renovación de fijos

**Objetivo:** saber con tiempo quién sigue el mes que viene y qué horarios van a quedar libres.

**Cerca del 20 de cada mes** revisa cada fijo, sus pagos y las semanas que faltó, y arma:

- un mensaje para cada uno ("¿seguís el mes que viene?"). Una persona lo aprueba y lo envía;
- quién está en riesgo de irse, y por qué lo marca;
- a medida que contestan, quién confirmó, quién no sigue y quién no respondió;
- qué horarios se liberarían, para ofrecerlos a tiempo.

**No hace solo:** dar de baja un fijo, liberar su horario ni escribirle a un profesional. Si alguien no contesta,
el horario sigue siendo suyo hasta que el equipo decida.

## Cómo se conecta

- Con herramientas chicas y concretas (por ejemplo "deudas pendientes" o "pagos de la semana"), no con acceso
  directo a la base. La forma prevista es un servidor MCP.
- Empieza en **solo lectura**. Sin teléfonos ni mails: el número lo pone el panel al enviar.
- Un agente por trabajo, con las reglas del negocio escritas en sus instrucciones.
- Se prueba con datos de prueba antes de conectarlo a los reales.

**Base que ya existe:** `alertas_pago()` calcula lo que falta pagar, los vencidos y los "Ya transferí". Las cuentas
las hace el sistema y el agente las usa: no calcula deudas por su cuenta. Hoy esa función pide sesión del equipo y
devuelve el WhatsApp, así que el agente necesita una versión propia, de solo lectura y sin ese dato.

## Mover una hora (lado del profesional)

En "Mi espacio" se mueve con el botón **Mover hora**. Escribiendo, se hace por **WhatsApp** (la página no tiene chat). La demo
(`/mi-espacio?demo&wa`) muestra la misma charla de los dos lados, el celular del profesional y el panel; entiende con reglas, no con IA.

**Cómo conviven los chats.** Hay una sola charla por persona, la de WhatsApp, y una sola agenda:
- El profesional escribe por WhatsApp y el asistente automático contesta y mueve la hora con las mismas reglas que la página.
- El equipo ve esa charla en el panel (*Asistente → Conversaciones*). Si contesta desde ahí o desde el celular, el automático se
  calla en ese chat hasta que se lo devuelven o pasan 60 minutos.
- Lo que no puede resolver queda *Para atender*. Para reservar manda el enlace de la página: no reserva por chat.

**El asistente real** usa estas mismas reglas (`supabase/32_mover_horas.sql` y la función `asistente-whatsapp`). Está apagado.

- Se puede cambiar **hasta 48 horas antes** del turno, y **hasta dos veces por mes** por profesional.
- Con menos de 48 horas ya no se cambia y la hora **se paga igual**.
- Supuestos de la demo, a confirmar: cuenta el mes en que se hace el cambio; si el horario nuevo cuesta más, paga la
  diferencia; si cuesta menos, no se devuelve.
- **Ingreso:** con Google u Outlook (Microsoft), o con celular y clave. No tiene acceso al panel del equipo.
  - **Google u Outlook:** la primera vez pone nombre y celular. No necesita código ni la línea de WhatsApp. Si ese celular ya
    es de un profesional cargado, entra con la cuenta vacía hasta que el equipo confirma que es la misma persona.
  - **Celular y clave:** confirma con un código por WhatsApp (dura 10 minutos) y elige su clave; si la olvida, la recupera
    igual. Si el celular estaba cargado con ese nombre, ve sus reservas; con otro nombre, lo resuelve el equipo.
- **Ya cargados sin celular:** en el sistema real, una cuenta nueva con el nombre de alguien ya cargado la tiene que unir el equipo.
- **Quién confirma:** la reserva flotante es directa, también para alguien nuevo. El horario fijo es un pedido: lo confirma el
  equipo y recién después se paga el primer mes. (La web pública hoy es distinta: el fijo se activa al pagarlo.)
- **Nunca se devuelve plata ni hay saldo a favor: la hora se reemplaza por otro horario.** Al mover se ofrecen hasta 2 horarios.
  Vale para las flotantes y para una semana del fijo (el resto del fijo sigue igual), y las dos cuentan en los 2 cambios del
  mes. (La web pública y los mensajes todavía dicen que con más de 72 horas queda a favor por dos meses: falta unificar.)
- **Liberar hora (fijo):** libera la hora de una semana para otra persona. Con 48 horas o más y el mes sin pagar, esa semana no
  se cobra; si ya está pago, o con menos de 48 horas, no se devuelve. La puede recuperar si sigue libre.
- **Sistema rígido a propósito:** cuanto más flexible, más desorden. Ante la duda, la opción más estricta.
- **Pago en el momento, con media hora de tolerancia:** al elegir un horario se guarda 30 minutos; sin la captura se
  libera solo. Un solo horario sin pagar por vez. La diferencia al mover también se paga en el momento.
- **Sin pagar y sin vencimiento:** solo lo que carga el equipo desde el panel.
- **Que no se pisen:** un horario tiene un solo dueño. La base lo impide (una sola reserva por consultorio, día y hora) y la
  prueba `probar_a_la_vez.sh` lo verifica con 20 pedidos a la vez. Al confirmar se vuelve a controlar que siga libre, y cada
  cuenta ve solo lo suyo: el horario de otra persona aparece como ocupado, sin nombre.
- **Color:** azul es fijo y rosa es flotante, en todas las listas.
- **Arranque interno:** la página no tiene ningún link desde la web pública. Primero la usa y la prueba el equipo.

## Falta definir

- Cobros: a qué hora se actualiza.
- Quién aprueba los mensajes.
- Cuándo insistir y con qué tono.
- Fijos: cómo se anota la respuesta (mientras no haya WhatsApp conectado, la carga el equipo) y hasta qué día se espera.
- Fijos: qué cuenta como "en riesgo" (por ejemplo, pagos atrasados o varias semanas sin venir).

## Bianki (página principal) y el asistente de WhatsApp

Los dos usan la misma agenda, los mismos precios y las mismas reglas. Se reparten el trabajo:

- **Bianki, en la web:** para quien busca. Contesta lo básico (precios, pago, qué incluye, horarios) y muestra lo que hay libre. No sabe quién escribe.
- **WhatsApp:** para quien ya alquila. Mover una hora, comprobantes y reservas hechas. Ahí se reconoce a la persona por su número.

Cuando a Bianki le piden algo de una reserva, dice la regla y abre WhatsApp con el mensaje ya escrito. La IA solo dice de qué es
la pregunta; el texto lo arma la web con los datos del sistema (`web/js/bianki.js`).
