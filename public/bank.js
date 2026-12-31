// Bancos y consejos: suplementos con evidencia, alternativas a cada bloque, qué comer con hambre y rutinas sin gimnasio.
import { addDays, diffDays, bodyStats, metricValue, programsOf, goalProgress, examSoon, prettyDate, startDate, fmt, norm } from './engine.js';
const es = (x) => String(x).replace('.', ',');
const SRC = {
  aesan: ['AESAN 2024', 'https://www.murciasalud.es/preevid/26471'], issn: ['ISSN', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7871530/'], ods: ['NIH, suplementos y ejercicio', 'https://ods.od.nih.gov/factsheets/ExerciseAndAthleticPerformance-HealthProfessional/'],
  efsaCaf: ['EFSA, cafeína', 'https://www.efsa.europa.eu/en/topics/topic/caffeine'], gard: ['Gardiner 2023', 'https://pubmed.ncbi.nlm.nih.gov/36870101/'], endo: ['Endocrine Society 2024', 'https://www.endocrine.org/clinical-practice-guidelines/vitamin-d-for-prevention-of-disease'], efsaUl: ['EFSA, límites máximos', 'https://www.efsa.europa.eu/en/topics/topic/dietary-reference-values'],
};
// lvl: 3 sólida · 2 útil en casos concretos · 1 poca
export const SUPPS = [
  { id: 'creatina', name: 'Creatina', lvl: 3, para: 'Fuerza y potencia en el gym. En carrera de fondo aporta poco.', when: 'breakfast', dose: () => '3,4 g de monohidrato',
    how: (k) => `Todos los días, también los que no entrenas. No hace falta fase de carga. La hora casi da igual: elige una que no se te olvide.${k ? ` La ISSN maneja 3–5 g al día; aquí uso el límite de la AESAN: 3 g de creatina, que son 3,4 g de monohidrato.` : ''}`, ojo: 'En el primer mes puedes subir 1–2 kg de agua: no es grasa. No la tomes con enfermedad renal.', src: ['aesan', 'issn', 'ods'] },
  { id: 'proteina', name: 'Proteína en polvo', lvl: 3, para: 'Solo si con la comida no llegas a tu proteína.', when: 'postgym', rest: true, dose: () => 'Un cazo, según la etiqueta',
    how: (k) => `Es comida cómoda, no un extra. ${k ? `Con ${es(k)} kg, el rango para deportistas es de ${Math.round(k * 1.2)} a ${Math.round(k * 2)} g de proteína al día en total.` : 'Apunta tu peso y te digo tu rango diario.'}`, ojo: 'Si ya llegas comiendo, no añade nada.', src: ['ods'] },
  { id: 'cafeina', key: true, name: 'Cafeína antes de entrenar', lvl: 3, para: 'Carreras y series. En pesas ayuda menos.', when: 'pregym', dose: (k) => `Hasta ${Math.min(200, Math.round((k || 60) * 3 / 10) * 10)} mg de una vez`,
    how: (k, c) => `Entre 15 y 60 minutos antes.${c?.bed ? ` Con tu hora de dormir, el último café antes de las ${fmt(c.bed - 530)} y un preentreno antes de las ${fmt(c.bed - 792)}.` : ''}`, ojo: 'Máximo 400 mg al día sumando café y bebidas. Si duermes mal, quítala antes que nada.', src: ['efsaCaf', 'gard', 'ods'] },
  { id: 'remolacha', key: true, name: 'Zumo de remolacha', lvl: 2, para: 'Carreras y pruebas de resistencia.', when: 'pregym', dose: () => '500 ml', how: () => 'Unas 2,5–3 horas antes de la carrera. Pruébalo en un entreno, nunca por primera vez el día de la prueba.', ojo: 'Puede teñir la orina de rosa; es inofensivo.', src: ['ods'] },
  { id: 'betaalanina', name: 'Beta-alanina', lvl: 2, para: 'Esfuerzos intensos de 1 a 4 minutos. Los resultados son desiguales.', when: 'lunch', dose: () => '4 g al día, en tomas de 2 g', how: () => 'Con las comidas, al menos 2–4 semanas.', ojo: 'Suele dar hormigueo. No hay datos de seguridad más allá de un año.', src: ['ods'] },
  { id: 'vitd', name: 'Vitamina D', lvl: 1, para: 'Solo si una analítica o tu médico dicen que te falta.', medical: true, how: () => 'En adultos sanos de menos de 50 años no se recomienda tomarla por sistema ni medirla por rutina.', ojo: 'El Whoop no detecta carencias.', src: ['endo'] },
  { id: 'magnesio', name: 'Magnesio', lvl: 1, para: 'Se vende para dormir y para los calambres; sin carencia, hay poca prueba.', medical: true, how: () => 'Primero, comida: frutos secos, legumbres, verdura de hoja.', ojo: 'De suplementos, no más de 250 mg al día.', src: ['efsaUl'] },
];
export const LVL = { 3: 'Evidencia sólida', 2: 'Útil en casos concretos', 1: 'Poca evidencia' };
export const srcOfSupp = (x) => x.src.map(k => SRC[k]);
export function ageOf(s, date) { const b = s.health?.birth; if (!b) return null; return Number(date.slice(0, 4)) - Number(b.slice(0, 4)) - (date.slice(5) < b.slice(5) ? 1 : 0); }
// Puerta de seguridad: sin edad y sin las tres preguntas no se propone ninguna cantidad
export function suppGate(s, date) {
  const H = s.health || {}; const age = ageOf(s, date);
  if (age == null || !H.asked) return { ok: false, why: 'faltan', t: 'Dime tu edad y tres cosas de salud y te digo qué te sirve y cuánto.' };
  if (age < 18) return { ok: false, why: 'edad', t: 'Con menos de 18 años no te propongo cantidades: los estudios son insuficientes. Háblalo con tu médico.' };
  if (H.kidney || H.meds || H.other) return { ok: false, why: 'medico', t: 'Por lo que has marcado, no te propongo cantidades. Enséñale esta lista a tu médico o farmacéutico antes de tomar nada.' };
  return { ok: true };
}
const live = (s) => (s.supps || []).filter(x => !s.deleted?.[x.id]);
export const hasSupp = (s, b) => live(s).find(x => x.bank === b.id || norm(x.name).includes(norm(b.name).split(' ')[0]));
export const suppStart = (s, date) => { const a = startDate(s); return a && a > date ? a : date; };
export function makeSupp(s, b, date) { const k = bodyStats(s, date).last?.v; return { id: 'sb' + Math.random().toString(36).slice(2, 10), bank: b.id, name: b.name, dose: b.dose(k), when: b.when, restDays: !!b.rest, from: suppStart(s, date), updatedAt: Date.now() }; }
const hist = (s, id, date, n) => { let d = 0, t = 0; for (let i = 1; i <= n; i++) { const v = s.log?.[addDays(date, -i)]?.blocks; if (!v) continue; t++; if (v['supp:' + id]?.status === 'done') d++; } return { d, t }; };
function proteinAvg(s, date) { const v = []; for (let i = 1; i <= 14; i++) { const p = (s.nutrition?.log?.[addDays(date, -i)] || []).reduce((t, x) => t + (Number(x.protein) || 0), 0); if (p) v.push(p); } return v.length >= 4 ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; }
// Lo que cambia con tu peso, tu sueño, tu Whoop y lo que entrenas. Devuelve frases con su acción.
export function suppAdvice(s, date, ctx = {}) {
  const out = []; const g = suppGate(s, date); const k = bodyStats(s, date, ctx).last?.v; const mv = (m, n) => { try { return metricValue(m, date, n, ctx); } catch { return null; } };
  const rec = mv('recovery', 7), sl = mv('sleepHours', 7), hrv = mv('hrv', 7), hrv28 = mv('hrv', 28);
  const tired = (rec != null && rec < 45) || (sl != null && sl < 6.5) || (hrv != null && hrv28 != null && hrv < hrv28 * .88);
  if (tired) out.push({ id: `sup-rest-${date.slice(0, 7)}`, t: 'Ahora, descanso antes que suplementos', b: `${sl != null ? `Duermes ${es(sl)} h de media` : `Tu recuperación media es del ${rec} %`} esta semana. Ningún bote arregla eso: acuéstate antes y revisa la cafeína.` });
  if (!g.ok) return out;
  const cre = SUPPS[0], own = hasSupp(s, cre), trains = s.modules?.training && Object.values(s.training?.days || {}).some(x => x && x !== 'run');
  if (!own && trains) out.push({ id: 'sup-crea', t: 'Creatina', b: 'Es el suplemento con más respaldo para la fuerza y entrenas con pesas.', add: 'creatina' });
  const pr = proteinAvg(s, date);
  if (pr != null && k && pr < k * 1.2 && !hasSupp(s, SUPPS[1])) out.push({ id: `sup-prot-${date.slice(0, 7)}`, t: `Te quedas en ${pr} g de proteína al día`, b: `Para tu peso, el mínimo de un deportista ronda los ${Math.round(k * 1.2)} g. Primero, comida; si no llegas, un batido.`, add: 'proteina' });
  let race = null; try { race = programsOf(s, date).find(p => p.type === 'run'); } catch { }
  if (race && !tired && !hasSupp(s, SUPPS[3])) out.push({ id: `sup-race-${race.id}`, t: 'Para tus carreras', b: 'Zumo de remolacha 2,5–3 h antes de los días clave. Pruébalo primero en un entreno.', see: 'remolacha' });
  const caf = hasSupp(s, SUPPS[2]); if (caf && sl != null && sl < 7) out.push({ id: `sup-caf-${date.slice(0, 7)}`, t: 'La cafeína te puede estar costando sueño', b: `Duermes ${es(sl)} h de media. Prueba dos semanas sin ella y comparamos.`, stop: caf.id });
  for (const x of live(s)) {
    const from = x.reviewed || x.from; if (!from || diffDays(date, from) < 28) continue; const h = hist(s, x.id, date, 28); const w0 = (s.metrics?.weight || []).filter(p => p.date <= addDays(from, 5)).at(-1)?.value; const dw = w0 && k ? Math.round((k - w0) * 10) / 10 : null;
    const pc = h.t ? Math.round(h.d / h.t * 100) : 0;
    out.push({ id: `sup-rev-${x.id}-${from}`, t: `${x.name}: revisión de 4 semanas`, b: `La has tomado ${h.d} de ${h.t} días. ${pc < 70 ? 'Así no se puede saber si sirve: cámbiala a una hora que no falles.' : 'Constancia buena: compara tus marcas con las de hace un mes.'}${x.bank === 'creatina' && dw > 0 ? ` Has subido ${es(dw)} kg; hasta 2 kg suele ser agua${s.body?.goalWeight && s.body.goalWeight < k ? ', así que no te asustes con tu objetivo de peso' : ''}.` : ''}`, keep: x.id, stop: x.id, move: pc < 70 ? x.id : null });
  }
  return out;
}

// ───────── Rutinas sin gimnasio ─────────
export const HOME = [
  { id: 'h-full', name: 'En casa, cuerpo entero', min: 30, ex: ['Flexiones 4×12', 'Sentadillas 4×20', 'Remo con mochila 4×12', 'Zancadas 3×12', 'Plancha 3×40 s'] },
  { id: 'h-push', name: 'En casa, empuje', min: 25, ex: ['Flexiones 4×12', 'Pica 3×10', 'Fondos en silla 3×12', 'Flexiones cerradas 3×10'] },
  { id: 'h-legs', name: 'En casa, pierna', min: 25, ex: ['Sentadilla búlgara 4×10', 'Puente a una pierna 3×12', 'Sentadilla con salto 3×12', 'Gemelos 4×20'] },
  { id: 'h-hotel', name: 'Hotel, 15 minutos', min: 15, ex: ['4 rondas: 10 flexiones, 15 sentadillas, 10 burpees, 30 s de plancha'] },
  { id: 'h-mob', name: 'Movilidad', min: 15, ex: ['Cadera 90/90', 'Gato-vaca', 'Isquios', 'Torácica en el suelo', 'Colgarse o niño'] },
];
// ───────── Tengo hambre: valores orientativos por ración ─────────
export const HUNGER = [
  ['Skyr o yogur alto en proteína', 16, 100], ['Dos huevos cocidos', 13, 145], ['Lata de atún al natural', 14, 65], ['Tostada integral con pavo', 13, 190], ['Queso fresco batido con fruta', 17, 150], ['Vaso de leche y plátano', 9, 220],
  ['Hummus con zanahoria', 6, 190], ['Edamame', 11, 120], ['Manzana y un puñado de nueces', 5, 270], ['Tostada con tomate y jamón', 12, 230], ['Fruta de temporada', 1, 80], ['Garbanzos tostados', 7, 150],
].map(([name, p, k]) => ({ name, p, k }));
// ───────── Cambiar por… ─────────
const A = (title, min, detail = '') => ({ title, min, detail });
export function swapsFor(b, s) {
  const mine = (s.training?.routines || []).filter(r => r.where && r.where !== 'gym').map(r => A(r.name, 30, (r.exercises || []).join(' · ')));
  const K = {
    gym: [...mine, ...HOME.map(h => A(h.name, h.min, h.ex.join(' · '))), A('Paseo rápido', 30, 'Sin parar, a paso ligero')],
    run: [A('Bici o elíptica', 30, 'Mismo esfuerzo, sin impacto'), A('Paseo rápido', 35), ...HOME.filter(h => ['h-hotel', 'h-mob'].includes(h.id)).map(h => A(h.name, h.min, h.ex.join(' · ')))],
    study: [A('Recordar sin mirar', 20, 'Escribe todo lo que sepas del tema y luego comprueba'), A('Test o preguntas', 25, 'Solo ejercicios, sin releer'), A('Explicarlo en voz alta', 15), A('Lo mínimo', 10, 'Una sola página o un ejercicio')],
    reading: [A('Cinco páginas', 10), A('Audiolibro andando', 25)],
    habit: [A(`${b.title}, versión corta`, Math.max(5, Math.round((b.end - b.start) / 3)), 'Lo mínimo para no romper la racha')],
    project: [A('El siguiente paso pequeño', 15, 'Una cosa que se pueda terminar'), A('Solo planificar', 10, 'Deja escrito qué harás la próxima vez')],
  };
  K.workout = K.run; K.aptitud = K.project; const k = /^leer/i.test(b.title) ? 'reading' : K[b.kind] ? b.kind : 'habit';
  const dur = b.end - b.start; return K[k].map(x => ({ ...x, min: Math.min(x.min, dur) })).slice(0, 8);
}
export const swappable = (b) => b.checkable && ['gym', 'run', 'workout', 'study', 'habit', 'project', 'aptitud', 'read', 'reading'].includes(b.kind);

// ───────── Consejos para el resto de objetivos ─────────
export function goalAdvice(s, date) {
  const out = []; const mo = date.slice(0, 7); const d0 = startDate(s); if (!d0 || diffDays(date, d0) < 21) return out;
  for (const g of s.goals || []) {
    let p; try { p = goalProgress(s, g, date); } catch { continue; } if (!p || p.composite || p.whoop || !['late', 'behind'].includes(p.state) || !(p.expected > 0) || !(p.target > 0)) continue;
    const f = (s.factions || []).find(x => x.id === g.faction); const r = p.current / p.expected; const real = Math.max(Math.ceil(p.current) + 1, Math.round(p.target * r));
    if (f && f.prio !== 'high') out.push({ id: `gprio-${g.id}-${mo}`, title: `«${g.title}» se queda atrás`, body: `Vas por ${es(p.current)} y tocaría ${es(p.expected)}. ¿Pongo ${f.name} a tope? Sus hábitos aguantan también los días cargados.`, action: { type: 'prio', faction: f.id, value: 'high' } });
    else if (r < .5 && real < p.target && !g.auto?.metric) out.push({ id: `gdown-${g.id}-${mo}`, title: `«${g.title}» necesita otro plan`, body: `A tu ritmo llegarías a ${es(real)}, no a ${es(p.target)}. ¿Lo dejo en ${es(real)}? Un objetivo que cumples vale más que uno que abandonas.`, action: { type: 'goalTarget', id: g.id, value: real } });
  }
  const ex = examSoon(s, date); const hi = (s.factions || []).filter(f => f.prio === 'high'); if (hi.length > 2) out.push({ id: `prio3-${mo}`, title: 'Demasiadas áreas a tope', body: `${hi.map(f => f.name).join(', ')}. Si todo es prioritario, nada lo es. Deja dos como mucho.`, action: { type: 'go', route: 'ajustes' } });
  return out.slice(0, 2);
}
