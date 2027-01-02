// Lo que se cuenta de cada consultorio (el id es el de la base).
// Lo usan la portada y la agenda completa.
export const CATALOGO = {
  1: { corto: 'Consultorio 1', lema: 'Amplio y con ventana a la calle: sobrio, para sesiones individuales y entrevistas.', fotos: ['c1-a', 'c1-b'],
       ideal: ['individual'], muebles: ['Escritorio', 'Sillas', 'Ventana a la calle', 'Aire acondicionado'], capacidad: '3 a 4', tipos: ['escritorio'], metros: '3,75 × 4,07 m' },
  2: { corto: 'Consultorio 2', lema: 'Cálido, con sofá y sillones: pensado para la escucha.', fotos: ['c2-a', 'c2-b'],
       ideal: ['individual', 'pareja'], muebles: ['Sofá', 'Sillones', 'Ventana a la calle', 'Aire acondicionado'], capacidad: '3', tipos: ['sillones'], metros: '3,95 × 2,99 m' },
  3: { corto: 'Consultorio 3', lema: 'El más amplio, en la esquina: ventanal redondeado al balcón y mucha luz natural.', fotos: ['c3-a', 'c3-b'],
       ideal: ['individual', 'pareja', 'familia'], muebles: ['Sofá', 'Sillones', 'Ventanal al balcón', 'Aire acondicionado'], capacidad: '4', tipos: ['sillones'], metros: '4,80 × 4,05 m' },
  4: { corto: 'Consultorio 4', lema: 'Sillones enfrentados y ventanales: ideal para terapia de pareja.', fotos: ['c4-a', 'c4-b'],
       ideal: ['individual', 'pareja'], muebles: ['Sillones enfrentados', 'Ventanal al balcón', 'Aire acondicionado'], capacidad: '2', tipos: ['sillones'], metros: '3,25 × 3,50 m' },
  5: { corto: 'Consultorio 5', lema: 'Interno y silencioso, da al pulmón: ideal para evaluar o para sesiones que necesitan calma.', fotos: ['c5-a', 'c5-b'],
       ideal: ['individual', 'evaluacion'], muebles: ['Escritorio', 'Sillones', 'Ventana al pulmón', 'Aire acondicionado'], capacidad: '3', tipos: ['escritorio', 'sillones'], metros: '3,49 × 2,40 m' },
  6: { corto: 'Salón', lema: 'Mesa y escritorio con balcón: grupos chicos, familias, supervisiones y talleres para padres.', fotos: ['c6-a', 'c6-b'],
       ideal: ['grupo', 'familia'], muebles: ['Mesa', 'Escritorio', 'Sillas para 5', 'Balcón', 'Aire acondicionado'], capacidad: '5', tipos: ['escritorio', 'grupos'], metros: '5,50 × 3,50 m' },
};

// Para mostrar "hasta 3 personas" o "3 a 4 personas"
export const personas = (cap) => (/ a /.test(cap) ? `${cap} personas` : `hasta ${cap} ${cap === '1' ? 'persona' : 'personas'}`);
// Máximo de personas (para filtrar por "¿cuántos son?")
export const maxPersonas = (cap) => Math.max(...String(cap || '1').match(/\d+/g).map(Number));

// Lo que incluyen todos los consultorios (se suma a los muebles de cada uno)
export const INCLUYE = ['Wifi de alta velocidad', 'Aire acondicionado', 'Café y snacks', 'Recepción y sala de espera', 'Habilitado por el Ministerio de Salud y para obras sociales'];

// Política de reserva y cancelación (la misma en la ficha, las preguntas frecuentes y el formulario)
export const POLITICA = {
  horas: [
    'Se abona el 100% al reservar.',
    'No se devuelve el dinero. Si no podés venir, reemplazás la hora por otro horario: hasta 48 horas antes y dos veces por mes.',
    'Si el horario nuevo cuesta más, pagás la diferencia en el momento. Con menos de 48 horas ya no se puede cambiar.',
  ],
  fijo: [
    'El horario fijo se paga por mes, por adelantado, del 1 al 10 de cada mes.',
    'El horario queda reservado para vos todas las semanas: nadie más lo toma.',
  ],
  corta: 'No se devuelve el dinero. Si no podés venir, reemplazás la hora por otro horario: hasta 48 horas antes y dos veces por mes.',
};
