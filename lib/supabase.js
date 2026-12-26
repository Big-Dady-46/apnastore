'use strict';

function getCfg() {
  return {
    url: String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, ''),
    key: String(
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_SECRET_KEY ||
      ''
    ).trim(),
    bucket: String(process.env.SUPABASE_STORAGE_BUCKET || 'product-images').trim()
  };
}

function isConfigured() {
  const { url, key } = getCfg();
  return Boolean(url && key);
}

function authHeaders(extra = {}) {
  const { key } = getCfg();
  const headers = {
    apikey: key,
    ...extra
  };
  if (key && !key.startsWith('sb_')) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

async function fetchStoreState() {
  const { url } = getCfg();
  if (!isConfigured()) return null;
  const endpoint = `${url}/rest/v1/store_state?id=eq.main&select=data`;
  const res = await fetch(endpoint, {
    method: 'GET',
    headers: authHeaders({ Accept: 'application/json' })
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Supabase GET failed (${res.status}): ${txt}`);
  }
  const rows = await res.json();
  if (Array.isArray(rows) && rows.length > 0 && rows[0].data) {
    return rows[0].data;
  }
  return null;
}

async function saveStoreState(data) {
  const { url } = getCfg();
  if (!isConfigured()) return false;
  const endpoint = `${url}/rest/v1/store_state?on_conflict=id`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: authHeaders({
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal'
    }),
    body: JSON.stringify({
      id: 'main',
      data,
      updated_at: new Date().toISOString()
    })
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Supabase SAVE failed (${res.status}): ${txt}`);
  }
  return true;
}

async function uploadImageToStorage(filename, buffer, mimeType) {
  const { url, bucket } = getCfg();
  if (!isConfigured()) return null;
  const safeName = encodeURIComponent(filename);
  const endpoint = `${url}/storage/v1/object/${bucket}/${safeName}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: authHeaders({
      'Content-Type': mimeType || 'image/png',
      'x-upsert': 'true'
    }),
    body: buffer
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Supabase Storage upload failed (${res.status}): ${txt}`);
  }
  return `${url}/storage/v1/object/public/${bucket}/${safeName}`;
}

module.exports = {
  isConfigured,
  fetchStoreState,
  saveStoreState,
  uploadImageToStorage
};
