# Agentes de IA para el panel (plan)

> Estado: **idea anotada, nada construido.** Falta que Nicolas confirme el alcance antes de programar.

## Orden

1. **Cobros** (el primero)
2. Analista del negocio: informe de los lunes
3. Renovación de fijos: el 20 de cada mes
4. Atención al profesional: cuando haya WhatsApp conectado

## Agente de cobros

**Objetivo:** tener un buen seguimiento de las reservas: quién pagó y quién no.

**Decidido por Nicolas:** el resumen se lee en el **panel** y sigue solo eso, quién pagó y quién no.

**Cada mañana** (horario a definir) cruza las reservas con los pagos registrados y arma:

- quién pagó;
- quién debe, cuánto, por qué reserva o fijo y hasta cuándo tiene para pagar;
- quién avisó "Ya transferí" y falta revisar su comprobante;
- el mensaje de WhatsApp listo para cada deudor. Una persona lo aprueba y lo envía.

**No hace solo:** registrar pagos, liberar o cancelar horarios, ni escribirle a un profesional.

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

## Falta definir

- Cobros: a qué hora se actualiza.
- Quién aprueba los mensajes.
- Cuándo insistir y con qué tono.
- Fijos: cómo se anota la respuesta (mientras no haya WhatsApp conectado, la carga el equipo) y hasta qué día se espera.
- Fijos: qué cuenta como "en riesgo" (por ejemplo, pagos atrasados o varias semanas sin venir).
