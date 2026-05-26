const SUPABASE_URL = 'https://qailorsqoeqmrpsydmkx.supabase.co';
const MAX_ROWS = 5000;

exports.handler = async function(event) {
  if (event.httpMethod !== 'POST') {
    return json(405, { error: 'Method not allowed' });
  }

  const requiredSecret = process.env.SYNC_SECRET;
  const providedSecret = event.headers['x-sync-secret'] || event.headers['X-Sync-Secret'];
  if (requiredSecret && providedSecret !== requiredSecret) {
    return json(401, { error: 'Sync secret incorrecto' });
  }

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    return json(500, { error: 'Falta SUPABASE_SERVICE_ROLE_KEY en Netlify' });
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { error: 'JSON invalido' });
  }

  const rows = Array.isArray(body.rows) ? body.rows : [];
  if (rows.length === 0) {
    return json(400, { error: 'No hay filas para importar' });
  }
  if (rows.length > MAX_ROWS) {
    return json(400, { error: `Demasiadas filas: maximo ${MAX_ROWS}` });
  }

  const payload = rows.map(row => ({
    id: clean(row.id),
    subject_id: clean(row.subject_id),
    statement: clean(row.statement),
    truco: clean(row.truco),
    notas: clean(row.notas)
  }));

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/import_question_helpers`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${serviceKey}`,
        'apikey': serviceKey
      },
      body: JSON.stringify({ payload })
    });

    const text = await res.text();
    if (!res.ok) {
      return json(res.status, { error: text });
    }

    return json(200, JSON.parse(text));
  } catch (error) {
    return json(500, { error: error.message });
  }
};

function clean(value) {
  if (value === null || value === undefined) return '';
  const text = String(value).trim();
  return text.toLowerCase() === 'null' ? '' : text;
}

function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store, max-age=0'
    },
    body: JSON.stringify(body)
  };
}
