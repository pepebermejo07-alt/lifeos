// Plantillas de configuración. "pepe" = tu Life OS; "blank" = para cualquier persona (onboarding).

const SETTINGS = {
  notify: { intensity: 'constante', reminderAfter: 15, repeatAfter: 25 },
  lock: { enabled: true, from: '2027-01-07', weekdayCritical: true, milestones: true, sundayAt: '21:00', graceMin: 30, weeklyMin: 60, opensLimit: 40, excuseMinutes: 90, minExcuseChars: 20 },
};

const E208 = 'ICADE · E-208';
export function presetPepe() {
  return {
    version: 1, edition: 2027,
    profile: {
      name: 'Pepe', tz: 'Europe/Madrid', tone: 'exigente',
      commuteMin: 45, commuteBuffer: 15, gymName: 'Vidig Castellana',
      trafficUrl: 'https://waze.com/ul?q=ICADE%20Alberto%20Aguilera%2023%20Madrid&navigate=yes',
      wake: { startDate: '2026-12-28', startTime: '10:00', target: '07:30', reachBy: '2027-01-17' },
      weekendWake: '08:30', sleepHours: 8,
      nutritionTip: 'Proteína en cada comida, verdura y agua',
    },
    schedule: {
      terms: [{
        name: '2º cuatrimestre 2026-27', from: '2027-01-18', to: '2027-05-07', breaks: [],
        blocks: [
          { dow: 1, start: '11:00', end: '13:45', subject: 'Técnicas de Argumentación y Debate', room: 'ICADE · E-101' },
          { dow: 1, start: '15:00', end: '16:45', subject: 'Legal English', room: 'ICADE' },
          { dow: 1, start: '17:00', end: '18:45', subject: 'Teoría jurídica del delito', room: E208 },
          { dow: 2, start: '15:00', end: '16:45', subject: 'Cristianismo y Ética Social', room: E208 },
          { dow: 2, start: '17:00', end: '18:45', subject: 'Sistema Judicial Español', room: E208 },
          { dow: 2, start: '19:00', end: '20:45', subject: 'Fundamentos de Derecho Mercantil', room: E208 },
          { dow: 3, start: '15:00', end: '16:45', subject: 'Fundamentos de Marketing', room: E208 },
          { dow: 3, start: '17:00', end: '18:45', subject: 'Teoría jurídica del delito', room: E208 },
          { dow: 3, start: '19:00', end: '20:45', subject: 'Macroeconomía', room: E208 },
          { dow: 4, start: '17:00', end: '18:45', subject: 'Contabilidad Financiera', room: E208 },
          { dow: 4, start: '19:00', end: '20:45', subject: 'Macroeconomía', room: E208 },
          { dow: 5, start: '15:00', end: '16:45', subject: 'Fundamentos de Marketing', room: E208 },
          { dow: 5, start: '17:00', end: '18:45', subject: 'Contabilidad Financiera', room: E208 },
        ],
      }],
    },
    subjects: [
      { name: 'Técnicas de Argumentación y Debate', aliases: ['debate', 'argumentacion', 'tad'] },
      { name: 'Legal English', aliases: ['legal english', 'ingles', 'english'] },
      { name: 'Teoría jurídica del delito', aliases: ['delito', 'penal'] },
      { name: 'Cristianismo y Ética Social', aliases: ['cristianismo', 'etica'] },
      { name: 'Sistema Judicial Español', aliases: ['judicial', 'sje'] },
      { name: 'Fundamentos de Derecho Mercantil', aliases: ['mercantil'] },
      { name: 'Fundamentos de Marketing', aliases: ['marketing', 'mkt'] },
      { name: 'Macroeconomía', aliases: ['macro'] },
      { name: 'Contabilidad Financiera', aliases: ['conta', 'contabilidad'] },
    ],
    recurring: [
      { id: 'vol', title: 'Voluntariado · desayunos', detail: 'Albergue', place: 'albergue', days: [4], start: '11:00', end: '12:30', commuteMin: 20, faction: 'personal', critical: true },
    ],
    habits: [
      { id: 'duolingo', title: 'Duolingo · francés', faction: 'mental', minutes: 15, critical: true },
      { id: 'lectura', title: 'Lectura', detail: '20 minutos, sin móvil', faction: 'mental', minutes: 20, when: 'night' },
      { id: 'movil', title: 'Móvil por debajo del límite', faction: 'mental', check: true },
      { id: 'proteina', title: 'Proteína suficiente hoy', faction: 'fisico', check: true },
      { id: 'unas', title: 'Sin morderme las uñas', faction: 'mental', check: true, private: true },
    ],
    training: {
      gymDays: { 2: 'Push', 3: 'Pull', 5: 'Piernas', 6: 'Torso + core' },
      runDays: [1, 4, 7], absDays: [1, 3, 5, 7],
      gymMin: 75, gymTravel: 20, runKm: 2, runStepKm: 0.25,
    },
    projects: [
      { id: 'andiron', name: 'Columna J. V. Andiron', aliases: ['columna', 'articulo', 'andiron'], level: 'activo', faction: 'aptitud',
        cadence: { days: [6], minutes: 60, title: 'Escribir la columna semanal' }, next: 'Cerrar la plantilla visual',
        metric: { name: 'Columnas publicadas', unit: 'columnas', target: 40, current: 1 },
        milestones: [{ id: 'andiron-1', title: 'Plantilla visual cerrada', due: '2027-01-17', important: false }], log: [] },
      { id: 'novela', name: 'Beautiful People', aliases: ['novela', 'beautiful people', 'bp'], level: 'activo', faction: 'aptitud',
        cadence: { days: [2, 4, 6], minutes: 45, title: 'Beautiful People · escribir' }, next: 'Empezar el manuscrito con el esquema',
        metric: { name: 'Palabras escritas', unit: 'palabras', target: 40000, current: 0 },
        milestones: [
          { id: 'novela-1', title: 'Capítulo 1 escrito', due: '2027-02-28', important: false },
          { id: 'novela-2', title: 'Primer tercio del manuscrito', due: '2027-07-31', important: false },
          { id: 'novela-3', title: '40.000 palabras', due: '2027-12-31', important: false }], log: [] },
      { id: 'banca', name: 'Banca de inversión', aliases: ['banca', 'ib'], level: 'activo', faction: 'profesional',
        cadence: { days: [3], minutes: 30, title: 'Banca: networking y técnicos' }, next: 'CV en formato banca',
        metric: { name: 'Contactos con profesionales', unit: 'cafés', target: 15, current: 0 },
        milestones: [
          { id: 'banca-1', title: 'CV formato banca + LinkedIn al día', due: '2027-02-15', important: false },
          { id: 'banca-2', title: 'Lista de programas de prácticas e insight days', due: '2027-03-15', important: false },
          { id: 'banca-3', title: '10 cafés con profesionales', due: '2027-06-30', important: false }], log: [] },
      { id: 'posgrado', name: 'Proyección internacional', aliases: ['posgrado', 'ivy', 'intercambio'], level: 'activo', faction: 'profesional',
        cadence: { days: [5], minutes: 30, title: 'Posgrado e intercambios' }, next: 'Shortlist de intercambios y veranos fuera',
        milestones: [
          { id: 'posgrado-1', title: 'Shortlist de intercambio / verano internacional', due: '2027-03-31', important: false },
          { id: 'posgrado-2', title: 'Requisitos de másters top (pruebas, notas, cartas)', due: '2027-06-30', important: false }], log: [] },
      { id: 'presidencia', name: 'Presidencia · reforma institucional', aliases: ['presidencia', 'reforma'], level: 'activo', faction: 'profesional',
        cadence: { days: [6], minutes: 45, title: 'Presidencia: texto de reforma' }, next: 'Texto de reforma del ejecutivo',
        milestones: [
          { id: 'presi-1', title: 'Texto de reforma del ejecutivo v1', due: '2027-04-30', important: false },
          { id: 'presi-2', title: 'Despachos pendientes', due: '2027-07-31', important: false }], log: [] },
      { id: 'investigacion', name: 'Itinerario de investigación', aliases: ['investigacion', 'tfg'], level: 'activo', faction: 'profesional',
        cadence: { days: [7], minutes: 30, title: 'Investigación: reunificación alemana' }, next: 'Índice del TFG de ADE',
        milestones: [{ id: 'inv-1', title: 'Índice del TFG de ADE (M&A · reunificación)', due: '2027-06-30', important: false }], log: [] },
      { id: 'worldorder', name: 'WORLD ORDER', level: 'vision', faction: 'aptitud', next: 'Definir MVP', milestones: [], log: [] },
      { id: 'corcho', name: 'Corcho de personas', level: 'vision', faction: 'aptitud', milestones: [], log: [] },
      { id: 'coeco', name: 'COECO', level: 'vision', faction: 'profesional', next: 'Desperdicio alimentario en hoteles', milestones: [], log: [] },
      { id: 'maison', name: 'Maison Automate', level: 'vision', faction: 'profesional', milestones: [], log: [] },
      { id: 'valet', name: 'Valet & Governess + Etiquette OS', level: 'vision', faction: 'profesional', milestones: [], log: [] },
      { id: 'rawbar', name: 'Raw-bar truck', level: 'vision', faction: 'profesional', milestones: [], log: [] },
    ],
    goals: [
      { id: 'g-verano', title: 'Verano de 10: grasa baja y abdominales', faction: 'fisico', unit: 'semanas cumplidas', target: 24, current: 0, deadline: '2027-06-21',
        milestones: [
          { id: 'verano-1', title: 'Foto y medidas de referencia (cintura)', due: '2027-01-18', important: false },
          { id: 'verano-2', title: 'Revisión: foto y cintura', due: '2027-03-31', important: false },
          { id: 'verano-3', title: 'Revisión final pre-verano', due: '2027-06-15', important: false }] },
      { id: 'g-madrugar', title: 'Despertar a las 7:30', faction: 'fisico', auto: { type: 'wake', days: 30 }, deadline: '2027-01-17' },
      { id: 'g-5k', title: 'Correr 5 km seguidos', faction: 'fisico', unit: 'km', target: 5, auto: { type: 'runKm' }, deadline: '2027-06-30' },
      { id: 'g-notas', title: 'Media ≥ 8,5 en el 2º cuatrimestre', faction: 'profesional', unit: 'media', target: 8.5, current: 0, deadline: '2027-06-30' },
      { id: 'g-libros', title: 'Leer 12 libros', faction: 'mental', unit: 'libros', target: 12, current: 0, deadline: '2027-12-31' },
      { id: 'g-duo', title: 'Racha de francés: 365 días', faction: 'mental', unit: 'días', target: 365, auto: { type: 'streak', id: 'habit:duolingo' }, deadline: '2027-12-31' },
      { id: 'g-aptitudes', title: '12 aptitudes nuevas', faction: 'aptitud', unit: 'aptitudes', target: 12, auto: { type: 'aptitudes' }, deadline: '2027-12-31' },
      { id: 'g-colchon', title: 'Colchón de seguridad', faction: 'personal', unit: '€', target: 1000, auto: { type: 'cushion' }, deadline: '2027-12-31' },
      { id: 'g-etf', title: 'Aportación semanal a ETF', faction: 'personal', unit: 'semanas', target: 52, auto: { type: 'count', prefix: 'fin:etf', from: '2027-01-01' }, deadline: '2027-12-31' },
      { id: 'g-vol', title: 'Voluntariado todos los jueves', faction: 'personal', unit: 'jueves', target: 40, auto: { type: 'count', prefix: 'rec:vol', from: '2027-01-01' }, deadline: '2027-12-31' },
    ],
    ambitions: [
      'Carrera en banca de inversión, M&A y capital privado hasta la alta dirección',
      'Posgrado en una institución de primer nivel internacional',
      'Vida profesional entre Madrid, Nueva York y París',
      'Independencia económica y patrimonio familiar sólido',
      'Combinar empresa, docencia universitaria y vida pública',
    ],
    finance: { cushionTarget: 1000, cushion: 0, weeklyETF: 11, etfs: ['EUNL', 'IUSQ', 'NQSE'], robo: 'Redondeos (robo-advisor)', bank: 'Revolut', log: [] },
    aptitude: {
      months: {
        '2026-12': { title: 'Magia con cartas', steps: ['Mezcla falsa y doble levantamiento', 'Truco 1 de principio a fin', 'Truco 2 con forzaje', 'Hacer los dos trucos a alguien'] },
        '2027-01': { title: 'Magia con cartas', steps: ['Mezcla falsa y doble levantamiento', 'Truco 1 de principio a fin', 'Truco 2 con forzaje', 'Hacer los dos trucos a alguien'] },
      },
    },
    tasks: [], log: {}, excuses: [], reviews: {}, overrides: {}, extraBlocks: {},
    calendar: { icsUrl: '', events: [] }, acceptedRecs: [], dismissedRecs: [],
    settings: structuredClone(SETTINGS),
    onboarded: true,
  };
}

export function presetBlank({ name = '', wakeNow = '09:00', wakeTarget = '07:30', tone = 'exigente' } = {}) {
  const today = new Date().toISOString().slice(0, 10);
  const reach = new Date(Date.now() + 28 * 86400000).toISOString().slice(0, 10);
  const now = new Date();
  return {
    version: 1, edition: now.getFullYear() + (now.getMonth() >= 10 ? 1 : 0),
    profile: { name, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid', tone, commuteMin: 30, commuteBuffer: 10, gymName: '', trafficUrl: '',
      wake: { startDate: today, startTime: wakeNow, target: wakeTarget, reachBy: reach }, weekendWake: '09:00', sleepHours: 8 },
    schedule: { terms: [] }, subjects: [], recurring: [],
    habits: [
      { id: 'lectura', title: 'Lectura', detail: '20 minutos', faction: 'mental', minutes: 20, when: 'night' },
      { id: 'movil', title: 'Móvil por debajo del límite', faction: 'mental', check: true },
    ],
    training: { gymDays: { 1: 'Completo', 3: 'Completo', 5: 'Completo' }, runDays: [2, 6], absDays: [2, 4, 7], gymMin: 60, gymTravel: 20, runKm: 2, runStepKm: 0.25 },
    projects: [], goals: [], ambitions: [],
    finance: { cushionTarget: 1000, cushion: 0, weeklyETF: 0, etfs: [], log: [] },
    aptitude: { months: {} },
    tasks: [], log: {}, excuses: [], reviews: {}, overrides: {}, extraBlocks: {},
    calendar: { icsUrl: '', events: [] }, acceptedRecs: [], dismissedRecs: [],
    settings: { ...structuredClone(SETTINGS), lock: { ...SETTINGS.lock, from: today } },
    onboarded: true,
  };
}
