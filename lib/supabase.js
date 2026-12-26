'use strict';

const SUPABASE_URL = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_KEY = String(
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY ||
  ''
).trim();
const STORAGE_BUCKET = String(process.env.SUPABASE_STORAGE_BUCKET || 'product-images').trim();

function isConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

function authHeaders(extra = {}) {
  const headers = {
    apikey: SUPABASE_KEY,
    ...extra
  };
  // Legacy JWT service_role keys use Bearer header; new sb_secret_ keys work with apikey alone (and Bearer is harmless only for JWTs)
  if (!SUPABASE_KEY.startsWith('sb_')) {
    headers.Authorization = `Bearer ${SUPABASE_KEY}`;
  }
  return headers;
}

async function fetchStoreState() {
  if (!isConfigured()) return null;
  const url = `${SUPABASE_URL}/rest/v1/store_state?id=eq.main&select=data`;
  const res = await fetch(url, {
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
  if (!isConfigured()) return false;
  const url = `${SUPABASE_URL}/rest/v1/store_state?on_conflict=id`;
  const res = await fetch(url, {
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
  if (!isConfigured()) return null;
  const safeName = encodeURIComponent(filename);
  const url = `${SUPABASE_URL}/storage/v1/object/${STORAGE_BUCKET}/${safeName}`;
  const res = await fetch(url, {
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
  return `${SUPABASE_URL}/storage/v1/object/public/${STORAGE_BUCKET}/${safeName}`;
}

module.exports = {
  isConfigured,
  fetchStoreState,
  saveStoreState,
  uploadImageToStorage
};
