const NEROON_API = 'https://tests.neroon.es';
const SUPABASE_URL = 'https://qailorsqoeqmrpsydmkx.supabase.co';
const BATCH_SIZE = 100;

exports.handler = async function(event) {
  if (event.httpMethod !== 'POST') {
    return json(405, { error: 'Method not allowed' });
  }

  const requiredSecret = process.env.SYNC_SECRET;
  const providedSecret = event.headers['x-sync-secret'] || event.headers['X-Sync-Secret'];
  if (requiredSecret && providedSecret !== requiredSecret) {
    return json(401, { error: 'Sync secret incorrecto' });
  }

  const neroonToken = process.env.NEROON_INGEST_TOKEN;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!neroonToken || !serviceKey) {
    return json(500, { error: 'Faltan NEROON_INGEST_TOKEN o SUPABASE_SERVICE_ROLE_KEY en Netlify' });
  }

  try {
    const subjectsRes = await fetch(`${NEROON_API}/api/subjects`, {
      headers: { 'X-Ingest-Token': neroonToken }
    });
    if (!subjectsRes.ok) {
      return json(subjectsRes.status, { error: `Neroon subjects HTTP ${subjectsRes.status}` });
    }

    const subjects = await subjectsRes.json();
    const dawAndalucia = subjects.filter(subject =>
      subject.courseId === 1 &&
      (subject.communityId === 1 || normalize(subject.community).includes('ANDALUC'))
    );

    const all = [];
    for (const subject of dawAndalucia) {
      const res = await fetch(`${NEROON_API}/api/subjects/${subject.id}/questions`, {
        headers: { 'X-Ingest-Token': neroonToken }
      });
      if (!res.ok) continue;

      const data = await res.json();
      const questions = Array.isArray(data.questions) ? data.questions : [];
      questions.forEach(q => all.push({
        id: q.id,
        statement: q.statement,
        options: q.options,
        correct_answer: q.correctAnswer,
        subject_name: data.subjectName || `${subject.name} - ${subject.community}`,
        subject_id: subject.id
      }));
    }

    let uploaded = 0;
    for (let i = 0; i < all.length; i += BATCH_SIZE) {
      const batch = all.slice(i, i + BATCH_SIZE);
      const res = await fetch(`${SUPABASE_URL}/rest/v1/questions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${serviceKey}`,
          'apikey': serviceKey,
          'Prefer': 'resolution=merge-duplicates'
        },
        body: JSON.stringify(batch)
      });

      if (!res.ok) {
        return json(500, { error: await res.text() });
      }
      uploaded += batch.length;
    }

    return json(200, {
      ok: true,
      subjects: dawAndalucia.length,
      uploaded
    });
  } catch (error) {
    return json(500, { error: error.message });
  }
};

function normalize(value) {
  return String(value || '').toUpperCase();
}

function json(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  };
}
