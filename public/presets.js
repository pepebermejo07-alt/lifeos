// Datos que tú me diste y que puedes importar (nada se activa solo).
const R = 'ICADE · E-208';
export const ICADE_2C = {
  term: {
    name: '2º cuatrimestre 2026-27', from: '2027-01-18', to: '2027-05-07', breaks: [],
    blocks: [
      { dow: 1, start: '11:00', end: '13:45', subject: 'Técnicas de Argumentación y Debate', room: 'ICADE · E-101' },
      { dow: 1, start: '15:00', end: '16:45', subject: 'Legal English', room: 'ICADE' },
      { dow: 1, start: '17:00', end: '18:45', subject: 'Teoría jurídica del delito', room: R },
      { dow: 2, start: '15:00', end: '16:45', subject: 'Cristianismo y Ética Social', room: R },
      { dow: 2, start: '17:00', end: '18:45', subject: 'Sistema Judicial Español', room: R },
      { dow: 2, start: '19:00', end: '20:45', subject: 'Fundamentos de Derecho Mercantil', room: R },
      { dow: 3, start: '15:00', end: '16:45', subject: 'Fundamentos de Marketing', room: R },
      { dow: 3, start: '17:00', end: '18:45', subject: 'Teoría jurídica del delito', room: R },
      { dow: 3, start: '19:00', end: '20:45', subject: 'Macroeconomía', room: R },
      { dow: 4, start: '17:00', end: '18:45', subject: 'Contabilidad Financiera', room: R },
      { dow: 4, start: '19:00', end: '20:45', subject: 'Macroeconomía', room: R },
      { dow: 5, start: '15:00', end: '16:45', subject: 'Fundamentos de Marketing', room: R },
      { dow: 5, start: '17:00', end: '18:45', subject: 'Contabilidad Financiera', room: R },
    ],
  },
  subjects: [
    { name: 'Técnicas de Argumentación y Debate', aliases: ['debate', 'argumentacion'] },
    { name: 'Legal English', aliases: ['legal english', 'ingles', 'english'] },
    { name: 'Teoría jurídica del delito', aliases: ['delito', 'penal'] },
    { name: 'Cristianismo y Ética Social', aliases: ['cristianismo', 'etica'] },
    { name: 'Sistema Judicial Español', aliases: ['judicial'] },
    { name: 'Fundamentos de Derecho Mercantil', aliases: ['mercantil'] },
    { name: 'Fundamentos de Marketing', aliases: ['marketing', 'mkt'] },
    { name: 'Macroeconomía', aliases: ['macro'] },
    { name: 'Contabilidad Financiera', aliases: ['conta', 'contabilidad'] },
  ],
};
export const VOLUNTARIADO = { title: 'Voluntariado · desayunos', days: [4], start: '11:00', end: '12:30', commuteMin: 20, critical: true };
export const TRAFFIC_ICADE = 'https://waze.com/ul?q=ICADE%20Alberto%20Aguilera%2023%20Madrid&navigate=yes';
export const FACTION_IDEAS = ['Físico', 'Mental', 'Profesional', 'Habilidades', 'Personal', 'Social', 'Finanzas', 'Creatividad', 'Estudios', 'Salud'];
