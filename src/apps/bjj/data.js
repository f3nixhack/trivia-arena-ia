/**
 * Catálogo técnico auténtico de BJJ F3nix Arena (adaptado del repertorio real de BJJ F3nix).
 * - 25 técnicas reales organizadas por cinturón (Blanco → Azul → Violeta → Marrón → Negro)
 * - Grafo táctico completo de Sparring IBJJF por posiciones + puntos oficiales (+2/+3/+4) + Tap-Out
 * - 14 escenarios reales de Árbitro Relámpago IBJJF
 */

export const BELT_TIERS = [
  { id: 'white', label: 'Blanco', minXp: 0, maxXp: 400, bg: '#F8FAFC', border: '#CBD5E1', barBg: '#0F172A', stripeColor: '#FFFFFF', text: '#0F172A' },
  { id: 'blue', label: 'Azul', minXp: 400, maxXp: 1000, bg: '#2563EB', border: '#60A5FA', barBg: '#0F172A', stripeColor: '#FFFFFF', text: '#FFFFFF' },
  { id: 'purple', label: 'Violeta', minXp: 1000, maxXp: 1900, bg: '#7C3AED', border: '#C084FC', barBg: '#0F172A', stripeColor: '#FFFFFF', text: '#FFFFFF' },
  { id: 'brown', label: 'Marrón', minXp: 1900, maxXp: 3200, bg: '#78350F', border: '#D97706', barBg: '#0F172A', stripeColor: '#FFFFFF', text: '#FEF3C7' },
  { id: 'black', label: 'Negro', minXp: 3200, maxXp: 5200, bg: '#111827', border: '#475569', barBg: '#DC2626', stripeColor: '#FFFFFF', text: '#F8FAFC' },
];

export function computeBeltProgress(bjjXp = 0) {
  let tier = BELT_TIERS[0];
  let nextTier = BELT_TIERS[1];
  for (let i = 0; i < BELT_TIERS.length; i += 1) {
    if (bjjXp >= BELT_TIERS[i].minXp) {
      tier = BELT_TIERS[i];
      nextTier = BELT_TIERS[i + 1] || null;
    }
  }
  const span = Math.max(1, tier.maxXp - tier.minXp);
  const progress = Math.min(1, Math.max(0, (bjjXp - tier.minXp) / span));
  const stripes = Math.min(4, Math.floor(progress * 5));
  return { tier, nextTier, stripes, pct: Math.round(progress * 100) };
}

export const BJJ_TECHNIQUES = [
  // ---- BLANCO ----
  {
    id: 'rnc_001',
    name: 'Mata-León (Rear Naked Choke)',
    pos: 'Espalda tomada',
    belt: 'white',
    cat: 'Sumisión',
    hint: 'Asegurá primero los dos ganchos antes de buscar el cuello.',
    steps: ['Tomar la espalda', 'Insertar ambos ganchos', 'Pasar el brazo bajo el mentón', 'Cerrar el candado y apretar'],
  },
  {
    id: 'armbar_001',
    name: 'Armbar desde Guardia',
    pos: 'Guardia cerrada',
    belt: 'white',
    cat: 'Sumisión',
    hint: 'El ángulo de cadera a 90° hace todo el trabajo.',
    steps: ['Controlar manga y tríceps', 'Girar la cadera a 90°', 'Pasar la pierna sobre el rostro', 'Juntar rodillas y elevar cadera'],
  },
  {
    id: 'kimura_001',
    name: 'Kimura desde Guardia',
    pos: 'Guardia cerrada',
    belt: 'white',
    cat: 'Sumisión',
    hint: 'Asegurá el agarre en 4 (sin pulgar) antes de rotar.',
    steps: ['Aislar la muñeca rival', 'Sentarte pegando pecho al hombro', 'Cerrar agarre Kimura en 4', 'Llevar la mano hacia su nuca'],
  },
  {
    id: 'triangle_001',
    name: 'Triángulo (Triangle Choke)',
    pos: 'Guardia abierta',
    belt: 'white',
    cat: 'Sumisión',
    hint: 'Cruzá su brazo atrapado y cortá el ángulo hacia el costado.',
    steps: ['Empujar un brazo y aislar el otro', 'Lanzar piernas sobre cuello y hombro', 'Cruzar el brazo y cortar ángulo', 'Cerrar candado y bajar la cabeza'],
  },
  {
    id: 'upa_001',
    name: 'Escape Upa (Puente)',
    pos: 'Montada abajo',
    belt: 'white',
    cat: 'Escape',
    hint: 'Bloqueá brazo y pie del mismo lado para anular su base.',
    steps: ['Atrapar un brazo pegado al pecho', 'Trabar el pie rival del mismo lado', 'Ejecutar puente explosivo de cadera', 'Rodar y quedar dentro de su guardia'],
  },

  // ---- AZUL ----
  {
    id: 'omoplata_001',
    name: 'Omoplata',
    pos: 'Guardia cerrada',
    belt: 'blue',
    cat: 'Sumisión',
    hint: 'Controlá su cadera para que no ruede hacia adelante.',
    steps: ['Aislar el brazo y romper postura', 'Girar cadera pasando pierna al hombro', 'Sentarte controlando su espalda', 'Elevar cadera presionando el hombro'],
  },
  {
    id: 'bow_arrow_001',
    name: 'Arco y Flecha (Bow & Arrow)',
    pos: 'Espalda tomada',
    belt: 'blue',
    cat: 'Sumisión',
    hint: 'Agarre profundo en solapa cruzada + pantalón a la altura de la rodilla.',
    steps: ['Agarrar profundo la solapa cruzada', 'Tomar el pantalón cerca de la rodilla', 'Sacar cadera hacia el costado', 'Estirar como arco jalando la solapa'],
  },
  {
    id: 'darce_001',
    name: "D'Arce Choke",
    pos: '100 Kilos / Media Guardia',
    belt: 'blue',
    cat: 'Sumisión',
    hint: 'Entrá profundo bajo la axila hasta tocar tu propio bíceps.',
    steps: ['Meter brazo bajo axila y cuello', 'Bajar su cabeza hacia el pecho', 'Cerrar candado en tu bíceps', 'Caminar hacia su cadera apretando'],
  },
  {
    id: 'knee_slice_001',
    name: 'Pase Knee Slice (Corte de Rodilla)',
    pos: 'Guardia abierta',
    belt: 'blue',
    cat: 'Pase',
    hint: 'Ganar el underhook del lado que cortás evita que tome tu espalda.',
    steps: ['Fijar tobillo y rodilla rival', 'Clavar rodilla al tatami en diagonal', 'Ganar underhook y controlar cabeza', 'Deslizar pierna libre a 100 Kilos'],
  },
  {
    id: 'clock_choke_001',
    name: 'Clock Choke desde Tortuga',
    pos: 'Tortuga arriba',
    belt: 'blue',
    cat: 'Sumisión',
    hint: 'Cargá tu peso sobre sus hombros mientras caminás en círculo.',
    steps: ['Deslizar mano profunda en la solapa', 'Controlar su brazo o cadera lejana', 'Poner peso vivo sobre su espalda', 'Caminar en círculo como un reloj'],
  },

  // ---- VIOLETA ----
  {
    id: 'berimbolo_001',
    name: 'Berimbolo a la Espalda',
    pos: 'Guardia De La Riva',
    belt: 'purple',
    cat: 'Toma de Espalda',
    hint: 'Primero sentalo en el tatami antes de invertir tu cadera.',
    steps: ['Enganchar De La Riva y tomar cinturón', 'Derribar su cadera al tatami', 'Invertir girando por debajo', 'Subir clavando ganchos en su espalda'],
  },
  {
    id: 'leg_drag_001',
    name: 'Pase Leg Drag (Arrastre)',
    pos: 'Guardia abierta',
    belt: 'purple',
    cat: 'Pase',
    hint: 'Pegá su cadera de costado contra tu muslo para matar su reposición.',
    steps: ['Tomar pantalón y tobillo rival', 'Cruzar su pierna sobre tu cadera', 'Aplastar su muslo contra el suelo', 'Controlar solapa y estabilizar lado'],
  },
  {
    id: 'x_guard_001',
    name: 'Raspada Técnica de Guardia X',
    pos: 'Guardia X',
    belt: 'purple',
    cat: 'Raspada',
    hint: 'Estirá tus piernas en X para quitarle todo el peso del pie apoyado.',
    steps: ['Entrar debajo formando X con piernas', 'Asegurar el tobillo sobre tu hombro', 'Estirar piernas proyectando su peso', 'Pararte técnico y consolidar arriba'],
  },
  {
    id: 'lasso_sweep_001',
    name: 'Raspada de Guardia Lazo',
    pos: 'Guardia Lazo',
    belt: 'purple',
    cat: 'Raspada',
    hint: 'Mantené el lazo bien profundo alrededor de su bíceps.',
    steps: ['Envolver su brazo en lazo profundo', 'Controlar manga opuesta bloqueando base', 'Cargar su peso sobre tus espinillas', 'Girar cadera y subir en 100 Kilos'],
  },
  {
    id: 'shin_sweep_001',
    name: 'Raspada Espinilla a Espinilla',
    pos: 'Guardia sentada',
    belt: 'purple',
    cat: 'Raspada',
    hint: 'Abrazá fuerte su pierna antes de caer hacia el costado.',
    steps: ['Pegar espinilla a su espinilla', 'Abrazar su pantorrilla con fuerza', 'Caer de costado cargando su pierna', 'Entrar a Single Leg X o subir arriba'],
  },

  // ---- MARRÓN ----
  {
    id: 'kneebar_001',
    name: 'Palanca de Rodilla (Kneebar)',
    pos: 'Enredo de piernas',
    belt: 'brown',
    cat: 'Sumisión',
    hint: 'Alineá su rodilla justo sobre tu cadera y apretá fuerte tus muslos.',
    steps: ['Aislar la pierna y apretar rodillas', 'Alinear su rodilla con tu cadera', 'Atrapar talón bajo tu axila', 'Extender cadera hacia adelante'],
  },
  {
    id: 'calf_slicer_001',
    name: 'Compresor de Gemelo (Calf Slicer)',
    pos: 'Media guardia / Truck',
    belt: 'brown',
    cat: 'Sumisión',
    hint: 'Tu espinilla actúa como cuña justo detrás de su rodilla.',
    steps: ['Insertar espinilla tras su rodilla', 'Trabar el triángulo sobre su pierna', 'Sujetar su tobillo con ambas manos', 'Comprimir jalando su pie hacia vos'],
  },
  {
    id: 'crab_ride_001',
    name: 'Crab Ride a Toma de Espalda',
    pos: 'Guardia invertida / Arriba',
    belt: 'brown',
    cat: 'Toma de Espalda',
    hint: 'Mantené ambos ganchos detrás de sus rodillas elevando su cadera.',
    steps: ['Insertar ganchos detrás de rodillas', 'Controlar cinturón con ambas manos', 'Rotar su cadera exponiendo espalda', 'Escalar y asegurar ganchos arriba'],
  },
  {
    id: 'worm_guard_001',
    name: 'Raspada de Guardia Gusano (Worm)',
    pos: 'Guardia De La Riva',
    belt: 'brown',
    cat: 'Raspada',
    hint: 'Envolvé su pierna con su propia solapa para anular su postura.',
    steps: ['Sacar la solapa larga del rival', 'Pasarla bajo su pierna a tu mano', 'Bloquear su pie libre con tu gancho', 'Desequilibrar hacia atrás y subir'],
  },
  {
    id: 'electric_chair_001',
    name: 'Silla Eléctrica (Electric Chair)',
    pos: 'Lockdown / Truck',
    belt: 'brown',
    cat: 'Sumisión',
    hint: 'Primero asegurá el underhook profundo bajo la pierna.',
    steps: ['Estirar con Lockdown su pierna', 'Entrar bajo la pierna con underhook', 'Atrapar su pie opuesto y estirar', 'Abrir piernas separando sus caderas'],
  },

  // ---- NEGRO ----
  {
    id: 'inside_heel_001',
    name: 'Inside Heel Hook (Saddle)',
    pos: 'Ashi Garami / Saddle',
    belt: 'black',
    cat: 'Sumisión',
    hint: 'Inmovilizá la rodilla primero; la rotación del talón es milimétrica.',
    steps: ['Trabar cadera y rodilla en Saddle', 'Exponer el talón sobre tu muñeca', 'Cerrar agarre corto mano con mano', 'Rotar cadera con torsión controlada'],
  },
  {
    id: 'crucifix_001',
    name: 'Crucifijo a Estrangulamiento',
    pos: 'Tortuga rival',
    belt: 'black',
    cat: 'Sumisión',
    hint: 'Atrapá su brazo inferior con tus piernas antes de rodar.',
    steps: ['Insertar pierna atrapando brazo cercano', 'Tomar muñeca lejana y rodar juntos', 'Bloquear su brazo entre tus muslos', 'Finalizar con estrangulamiento a 1 brazo'],
  },
  {
    id: 'gogoplata_001',
    name: 'Gogoplata desde Rubber Guard',
    pos: 'Guardia alta',
    belt: 'black',
    cat: 'Sumisión',
    hint: 'Quebrá su postura bien abajo antes de cruzar la espinilla.',
    steps: ['Asegurar control alto de Rubber Guard', 'Despejar su brazo hacia afuera', 'Cruzar tu espinilla bajo su mentón', 'Tirar de su nuca contra tu espinilla'],
  },
  {
    id: 'granby_001',
    name: 'Granby Roll (Escape Dinámico)',
    pos: 'Tortuga abajo',
    belt: 'black',
    cat: 'Escape',
    hint: 'Rodá sobre la línea de los hombros, nunca sobre el cuello.',
    steps: ['Detectar espacio en cadera rival', 'Meter hombro rodando sobre omóplatos', 'Girar piernas frente a su pecho', 'Recuperar guardia abierta activa'],
  },
  {
    id: 'guillotine_hf_001',
    name: 'Guillotina High-Elbow',
    pos: 'Front Headlock',
    belt: 'black',
    cat: 'Sumisión',
    hint: 'Elevar el codo superior corta el espacio de escape al instante.',
    steps: ['Aislar cabeza en Front Headlock', 'Elevar el codo sobre su espalda', 'Caer a guardia cerrando cadera', 'Doblarlo en C apretando hacia arriba'],
  },
];

// ---- MODO 2: SPARRING TÁCTICO IBJJF ----
export const SPARRING_POSITIONS = {
  standing: { label: 'De Pie · Grip Fight', zone: 'Centro del Tatami', dominance: 0, badge: '⚖️ NEUTRAL', color: 'text-sky-300' },
  guard_bottom: { label: 'Guardia Cerrada (Abajo)', zone: 'Defensa Activa', dominance: 0, badge: '🛡️ GUARDIA', color: 'text-cyan-300' },
  guard_top: { label: 'Guardia Abierta (Arriba)', zone: 'Presión de Pase', dominance: 1, badge: '⬆️ ARRIBA', color: 'text-teal-300' },
  side_top: { label: '100 Kilos (Arriba)', zone: 'Control Lateral', dominance: 2, badge: '🔥 DOMINIO', color: 'text-emerald-300' },
  side_bottom: { label: '100 Kilos (Abajo)', zone: 'Peligro · Escapá', dominance: -2, badge: '⚠️ PELIGRO', color: 'text-rose-300' },
  mount_top: { label: 'Montada Completa (Arriba)', zone: 'Zona de Sumisión', dominance: 3, badge: '👑 MONTADA', color: 'text-amber-300' },
  back_top: { label: 'Espalda con Ganchos', zone: 'Control Total', dominance: 4, badge: '💀 ESPALDA', color: 'text-yellow-300' },
};

export const SPARRING_MOVES = {
  standing: [
    { name: 'Derribo Double-Leg', tag: '+2 PTS', cost: 22, rate: 0.64, okPos: 'guard_top', pts: 2, adv: 0, okMsg: '¡Derribo limpio a dos piernas! (+2 pts)', failPos: 'guard_bottom', rPts: 2, failMsg: 'Hizo sprawl y te llevó abajo (+2 rival).' },
    { name: 'Llamar a Guardia Cerrada', tag: 'Control', cost: 10, rate: 0.88, okPos: 'guard_bottom', pts: 0, adv: 0, okMsg: 'Cerraste guardia segura con buen agarre.', failPos: 'side_bottom', rPts: 3, failMsg: 'Entraste abierto y te pasó directo (+3 rival).' },
    { name: 'Tiro de Cadera (Seoi)', tag: '+2 PTS', cost: 26, rate: 0.52, okPos: 'side_top', pts: 2, adv: 1, okMsg: '¡Proyección directa a 100 Kilos! (+2 pts + Vent)', failPos: 'side_bottom', rPts: 2, failMsg: 'Te frenó la cadera y cayó arriba (+2 rival).' },
    { name: 'Controlar Agarres y Respirar', tag: '+Aire', cost: -18, rate: 0.9, okPos: 'standing', pts: 0, adv: 0, okMsg: 'Recuperaste aire manteniendo distancia.', failPos: 'guard_bottom', rPts: 0, failMsg: 'Te obligó a sentarte a guardia.' },
  ],
  guard_bottom: [
    { name: 'Raspada de Tijera', tag: '+2 PTS', cost: 18, rate: 0.66, okPos: 'mount_top', pts: 2, adv: 0, okMsg: '¡Raspada perfecta directo a Montada! (+2 pts)', failPos: 'guard_bottom', rPts: 0, failMsg: 'Defendió la base, seguís en guardia.' },
    { name: 'Armbar desde Guardia', tag: 'SUMISIÓN', cost: 24, rate: 0.48, okPos: 'guard_bottom', pts: 0, adv: 0, finish: true, okMsg: '💥 ¡PALANCA AL BRAZO! El rival tapea al instante.', failPos: 'side_bottom', rPts: 3, failMsg: 'Sacó el codo y pasó tu guardia (+3 rival).' },
    { name: 'Triángulo Sorpresa', tag: 'SUMISIÓN', cost: 22, rate: 0.52, okPos: 'guard_bottom', pts: 0, adv: 0, finish: true, okMsg: '💥 ¡TRIÁNGULO APRETADO! ¡TAP-OUT!', failPos: 'guard_bottom', rPts: 0, rAdv: 1, failMsg: 'Posturó a tiempo, salvó el cuello (Ventaja rival).' },
    { name: 'Romper Postura y Respirar', tag: '+Aire', cost: -20, rate: 0.85, okPos: 'guard_bottom', pts: 0, adv: 1, okMsg: 'Recuperaste aire amenazando solapa (+Ventaja).', failPos: 'side_bottom', rPts: 3, failMsg: 'Abrió tus piernas y pasó a 100 Kilos (+3 rival).' },
  ],
  guard_top: [
    { name: 'Pase Knee Slice', tag: '+3 PTS', cost: 20, rate: 0.68, okPos: 'side_top', pts: 3, adv: 0, okMsg: '¡Corte de rodilla impecable! Estabilizás 100 Kilos (+3 pts).', failPos: 'guard_bottom', rPts: 0, failMsg: 'Te recuperó la guardia cerrada.' },
    { name: 'Pase Toreando', tag: '+3 PTS', cost: 24, rate: 0.6, okPos: 'side_top', pts: 3, adv: 1, okMsg: '¡Toreando explosivo a 100 Kilos! (+3 pts)', failPos: 'guard_bottom', rPts: 2, failMsg: 'Te enganchó el pie y te raspó (+2 rival).' },
    { name: 'Tomar Espalda en Transición', tag: '+4 PTS', cost: 28, rate: 0.45, okPos: 'back_top', pts: 4, adv: 0, okMsg: '¡Giro ninja! Metiste ambos ganchos en su espalda (+4 pts).', failPos: 'guard_bottom', rPts: 0, failMsg: 'No cerró el ángulo, volvés a su guardia.' },
    { name: 'Presión Fija y Aire', tag: '+Aire', cost: -18, rate: 0.88, okPos: 'guard_top', pts: 0, adv: 0, okMsg: 'Peso vivo sobre sus rodillas mientras recuperás aire.', failPos: 'guard_bottom', rPts: 0, failMsg: 'Te cerró guardia de nuevo.' },
  ],
  side_top: [
    { name: 'Pasar a Montada', tag: '+4 PTS', cost: 18, rate: 0.7, okPos: 'mount_top', pts: 4, adv: 0, okMsg: '¡Montada limpia 3 segundos! (+4 pts)', failPos: 'guard_top', rPts: 0, failMsg: 'Metió la rodilla y repuso guardia.' },
    { name: 'Kimura desde 100 Kilos', tag: 'SUMISIÓN', cost: 24, rate: 0.56, okPos: 'side_top', pts: 0, adv: 0, finish: true, okMsg: '💥 ¡KIMURA CERRADA! El rival golpea el tatami.', failPos: 'guard_top', rPts: 0, failMsg: 'Unió manos y recuperó guardia.' },
    { name: 'Tomar Espalda en Escape', tag: '+4 PTS', cost: 22, rate: 0.62, okPos: 'back_top', pts: 4, adv: 0, okMsg: '¡Aprovechaste su giro y metiste ganchos! (+4 pts)', failPos: 'standing', rPts: 0, failMsg: 'Se levantó explosivo y volvieron de pie.' },
    { name: 'Crossface Pesado (+Aire)', tag: '+Aire', cost: -20, rate: 0.9, okPos: 'side_top', pts: 0, adv: 0, okMsg: 'Lo cansás con presión de hombro y recuperás aire.', failPos: 'guard_bottom', rPts: 0, failMsg: 'Hizo fuga de cadera y repuso guardia.' },
  ],
  side_bottom: [
    { name: 'Fuga de Cadera (Shrimp)', tag: 'Escape', cost: 18, rate: 0.74, okPos: 'guard_bottom', pts: 0, adv: 0, okMsg: '¡Excelente fuga de cadera! Recuperás la guardia.', failPos: 'side_bottom', rPts: 0, rSub: true, failMsg: 'Te aisló el brazo en Kimura... ¡peligro de Tap-Out!' },
    { name: 'Underhook y Levantarse', tag: 'Escape', cost: 24, rate: 0.58, okPos: 'standing', pts: 0, adv: 0, okMsg: '¡Gran underhook! Te parás y salís del peligro.', failPos: 'side_bottom', rPts: 4, failMsg: 'Te cerró el espacio y montó (+4 rival).' },
    { name: 'Marcos Defensivos (+Aire)', tag: '+Aire', cost: -18, rate: 0.82, okPos: 'side_bottom', pts: 0, adv: 0, okMsg: 'Protegiste el cuello y recuperaste aire.', failPos: 'side_bottom', rPts: 0, rSub: true, failMsg: 'Encajó estrangulamiento de brazo... ¡al límite!' },
    { name: 'Puente Explosivo', tag: 'Escape', cost: 26, rate: 0.54, okPos: 'guard_top', pts: 2, adv: 0, okMsg: '¡Inversión brutal! Quedás arriba (+2 pts).', failPos: 'side_bottom', rPts: 0, rAdv: 1, failMsg: 'Absorbió el puente con buena base.' },
  ],
  mount_top: [
    { name: 'Armbar desde Montada', tag: 'SUMISIÓN', cost: 22, rate: 0.68, okPos: 'mount_top', pts: 0, adv: 0, finish: true, okMsg: '💥 ¡ARMBAR DE MANUAL DESDE MONTADA! ¡TAP-OUT!', failPos: 'guard_bottom', rPts: 0, failMsg: 'Defendió el brazo y giró a guardia.' },
    { name: 'Estrangulamiento Cruzado', tag: 'SUMISIÓN', cost: 20, rate: 0.65, okPos: 'mount_top', pts: 0, adv: 0, finish: true, okMsg: '💥 ¡SOLAPA PROFUNDA! El rival tapea sin aire.', failPos: 'mount_top', rPts: 0, adv: 1, failMsg: 'Bloqueó la segunda mano (+Ventaja para vos).' },
    { name: 'Ir a la Espalda (Gift Wrap)', tag: '+4 PTS', cost: 18, rate: 0.72, okPos: 'back_top', pts: 4, adv: 0, okMsg: '¡Envolviste el brazo y tomaste la espalda! (+4 pts)', failPos: 'side_top', rPts: 0, failMsg: 'Quedás seguro en 100 Kilos.' },
    { name: 'Estabilizar Montada (+Aire)', tag: '+Aire', cost: -18, rate: 0.9, okPos: 'mount_top', pts: 0, adv: 0, okMsg: 'Ganchos bajos firmes mientras recuperás estamina.', failPos: 'guard_bottom', rPts: 0, failMsg: 'Te sacó con un Upa justo.' },
  ],
  back_top: [
    { name: 'Mata-León (RNC)', tag: 'SUMISIÓN', cost: 20, rate: 0.78, okPos: 'back_top', pts: 0, adv: 0, finish: true, okMsg: '💥 ¡MATA-LEÓN PERFECTO! ¡VICTORIA POR SUMISIÓN!', failPos: 'back_top', rPts: 0, adv: 1, failMsg: 'Metió el mentón, seguís en su espalda (+Ventaja).' },
    { name: 'Arco y Flecha (Bow & Arrow)', tag: 'SUMISIÓN', cost: 24, rate: 0.74, okPos: 'back_top', pts: 0, adv: 0, finish: true, okMsg: '💥 ¡ARCO Y FLECHA LETAL! ¡TAP-OUT INMEDIATO!', failPos: 'side_top', rPts: 0, failMsg: 'Escapó la espalda pero controlás 100 Kilos.' },
    { name: 'Ajustar Seatbelt (+Aire)', tag: '+Aire', cost: -20, rate: 0.92, okPos: 'back_top', pts: 0, adv: 0, okMsg: 'Controlás totalmente la espalda recuperando aire.', failPos: 'mount_top', rPts: 0, failMsg: 'Rodó hacia adelante y caés en Montada.' },
    { name: 'Armbar desde Espalda', tag: 'SUMISIÓN', cost: 22, rate: 0.7, okPos: 'back_top', pts: 0, adv: 0, finish: true, okMsg: '💥 ¡ARMBAR DESDE LA ESPALDA! ¡FINALIZACIÓN!', failPos: 'guard_bottom', rPts: 0, failMsg: 'Perdiste el gancho y caíste a guardia.' },
  ],
};

// ---- MODO 3: ÁRBITRO RELÁMPAGO IBJJF ----
export const REF_SCENARIOS = [
  { situation: 'Derriba con Single-Leg limpio y estabiliza arriba durante 3 segundos.', tag: 'De Pie → Tatami', answer: 'pts2', explain: 'Derribo legal estabilizado 3 segundos = +2 Puntos.' },
  { situation: 'Ejecuta raspada de tijera desde guardia cerrada y queda arriba 3 segundos.', tag: 'Guardia → Arriba', answer: 'pts2', explain: 'Raspada desde guardia estabilizada = +2 Puntos.' },
  { situation: 'Cruza la guardia abierta, llega a 100 Kilos y estabiliza pecho con pecho 3s.', tag: 'Pase de Guardia', answer: 'pts3', explain: 'Pase de guardia completo y estabilizado = +3 Puntos.' },
  { situation: 'Pasa a Montada completa con ambas rodillas en el tatami durante 3 segundos.', tag: 'Control Dominante', answer: 'pts4', explain: 'Montada estabilizada 3 segundos = +4 Puntos.' },
  { situation: 'Toma la espalda y coloca ambos ganchos por dentro de los muslos durante 3s.', tag: 'Toma de Espalda', answer: 'pts4', explain: 'Control de espalda con ambos ganchos (sin cruzar pies) = +4 Puntos.' },
  { situation: 'Coloca Rodilla en el Estómago manteniendo la otra pierna apoyada por 3s.', tag: 'Presión Arriba', answer: 'pts2', explain: 'Rodilla en la panza (Knee on Belly) estabilizada 3s = +2 Puntos.' },
  { situation: 'Cierra un Triángulo ajustado; el rival queda en peligro real pero logra escapar.', tag: 'Casi Sumisión', answer: 'adv', explain: 'Intento de sumisión con peligro real sin finalizar = 1 Ventaja.' },
  { situation: 'Pasa la guardia llegando a 100 Kilos, pero el rival repone al segundo 2.', tag: 'Pase Incompleto', answer: 'adv', explain: 'No llegó a los 3 segundos de estabilización = 1 Ventaja.' },
  { situation: 'De pie se sienta a guardia sin haber tocado ni agarrado el kimono del rival.', tag: 'Regla IBJJF', answer: 'pen', explain: 'Llamar a guardia sin agarre previo es falta = Penalidad.' },
  { situation: 'Mete los dedos por dentro de la manga del kimono del oponente para agarrar.', tag: 'Agarre Ilegal', answer: 'pen', explain: 'Introducir los dedos dentro de mangas o botamangas = Penalidad.' },
  { situation: 'Se queda pasivo 25 segundos sin atacar ni buscar progresión de posición.', tag: 'Falta de Combatividad', answer: 'pen', explain: 'Amarrar sin buscar avanzar posición (stalling) = Penalidad.' },
  { situation: 'Casi completa una raspada obligando al rival a caer de espalda, pero vuelve rápido.', tag: 'Casi Raspada', answer: 'adv', explain: 'Desequilibrio claro sin estabilizar arriba 3s = 1 Ventaja.' },
  { situation: 'En cinturón blanco intenta una llave de talón giratoria (Heel Hook).', tag: 'Golpe Ilegal', answer: 'pen', explain: 'Heel Hook está estrictamente prohibido en Gi y cinturón blanco = Falta grave.' },
  { situation: 'Logra Montada Técnica (un pie apoyado, rival de costado) estabilizando 3 segundos.', tag: 'Montada Técnica', answer: 'pts4', explain: 'La Montada Técnica estabilizada 3 segundos vale igual = +4 Puntos.' },
];
