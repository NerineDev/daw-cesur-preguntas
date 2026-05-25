(async function () {
  'use strict';

  const SUPABASE_URL = 'https://qailorsqoeqmrpsydmkx.supabase.co';
  const SERVICE_KEY  = prompt('Pega tu Supabase service_role key. No lo guardes en codigo publico.');

  if (!SERVICE_KEY) {
    console.warn('[ingest] Cancelado: falta service_role key.');
    return;
  }

  const COMMUNITY_RX = /\s-\s([A-ZÁÉÍÓÚÜÑ][A-ZÁÉÍÓÚÜÑ\s]+)$/;
  function clean(s) { return (s || '').trim().replace(/\s+/g, ' '); }

  function detectSubject() {
    const activeEl = document.querySelector('a.active .media-body:not(.subtext)');
    const ownName = clean(activeEl && activeEl.textContent);
    if (!ownName) return null;
    if (COMMUNITY_RX.test(ownName)) return ownName;
    const counts = new Map();
    document.querySelectorAll('.media-body:not(.subtext)').forEach(node => {
      const t = clean(node.textContent);
      const m = t.match(COMMUNITY_RX);
      if (m) counts.set(m[1].trim(), (counts.get(m[1].trim()) || 0) + 1);
    });
    if (counts.size === 0) return ownName;
    const top = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0][0];
    return `${ownName} - ${top}`;
  }

  function detectCourse() {
    try {
      const el = document.querySelector('a.active .media-body.subtext.text-muted');
      return clean(el && el.textContent) || null;
    } catch { return null; }
  }

  const subjectName = detectSubject();
  if (!subjectName) {
    alert('No se detectó asignatura. Asegúrate de estar en la página de revisión con la barra lateral visible.');
    return;
  }
  const courseName = detectCourse();

  // Map subject name to subject_id
  const SUBJECT_MAP = {
    'Despliegue de Aplicaciones Web - ANDALUCÍA': 6,
    'HLC (Blockchain) - ANDALUCÍA': 12,
    'INGLÉS - 0179 - ANDALUCÍA': 15,
    'Desarrollo Web Entorno Servidor - ANDALUCÍA': 16,
    'Diseño de Interfaces Web - ANDALUCÍA': 17,
    'Desarrollo Web Entorno Cliente - ANDALUCÍA': 27,
    'Itinerario para la empleabilidad II - ANDALUCÍA': 30,
  };
  const subjectId = SUBJECT_MAP[subjectName] || null;

  const preguntas = [];
  document.querySelectorAll('.que').forEach(bloque => {
    const enunciadoNode = bloque.querySelector('.qtext');
    const enunciado = enunciadoNode ? enunciadoNode.innerText.trim() : '';
    const opciones = [];
    bloque.querySelectorAll('.answer div, .answer label').forEach(n => {
      const t = n.innerText.replace(/^[a-z]\. */i, '').trim();
      if (t) opciones.push(t);
    });
    const feedbackNode = bloque.querySelector('.rightanswer');
    let correcta = '';
    if (feedbackNode) {
      correcta = feedbackNode.innerText
        .replace(/^La respuesta correcta es:\s*/i, '')
        .replace(/^Las respuestas correctas son:\s*/i, '')
        .trim();
    }
    if (enunciado && correcta && opciones.length > 0) {
      preguntas.push({
        statement: enunciado,
        options: [...new Set(opciones)],
        correct_answer: correcta,
        subject_name: subjectName,
        subject_id: subjectId
      });
    }
  });

  if (preguntas.length === 0) {
    alert('No se detectaron preguntas. Asegúrate de estar en la revisión del test.');
    return;
  }

  console.log(`[ingest] "${subjectName}" — ${preguntas.length} preguntas. Enviando a Supabase...`);

  const res = await fetch(`${SUPABASE_URL}/rest/v1/questions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${SERVICE_KEY}`,
      'apikey': SERVICE_KEY,
      'Prefer': 'resolution=ignore-duplicates'
    },
    body: JSON.stringify(preguntas)
  });

  if (res.ok) {
    alert(`Listo — ${preguntas.length} preguntas enviadas a tu Supabase.\nAsignatura: ${subjectName}`);
  } else {
    const err = await res.text();
    alert('Error: ' + err);
  }
})();
