// The real server: Supabase (Postgres + file storage + realtime). See supabase/schema.sql.
// Everything sent here is already encrypted on the phone; the server only ever sees scrambled bytes.

const BUCKET = 'vault';

const fail = (error) => {
  const e = new Error(error.message || String(error));
  e.code = error.code;
  throw e;
};

export function supabaseBackend(client, { url, anonKey }) {
  async function token() {
    const { data } = await client.auth.getSession();
    if (!data.session) throw new Error('Signed out');
    return data.session.access_token;
  }

  return {
    async status() {
      const { data, error } = await client.rpc('vault_status');
      if (error) fail(error);
      return data;
    },
    async createVault({ salt, iterations, check, proof, person }) {
      const { data, error } = await client.rpc('create_vault', { p_salt: salt, p_iterations: iterations, p_check: check, p_proof: proof, p_person: person });
      if (error) fail(error);
      return data;
    },
    async claimPerson(person, proof) {
      const { data, error } = await client.rpc('claim_person', { p_person: person, p_proof: proof });
      if (error) fail(error);
      return data;
    },
    async listPhrases(since) {
      let q = client.from('phrases').select('*').order('updated_at', { ascending: true });
      if (since) q = q.gte('updated_at', since);
      const { data, error } = await q;
      if (error) fail(error);
      return data;
    },
    async getPhrase(id) {
      const { data, error } = await client.from('phrases').select('*').eq('id', id).maybeSingle();
      if (error) fail(error);
      return data;
    },
    async insertPhrase({ id, enc }) {
      const { data, error } = await client.from('phrases').insert({ id, enc, version: 1 }).select().single();
      if (error) {
        if (error.code === '23505') return null; // already there
        fail(error);
      }
      return data;
    },
    // Only succeeds if nobody saved since we read it; otherwise returns null and the caller re-applies.
    async updatePhrase(id, { enc, deleted }, expectedVersion) {
      const { data, error } = await client
        .from('phrases')
        .update({ enc, deleted: !!deleted, version: expectedVersion + 1 })
        .eq('id', id)
        .eq('version', expectedVersion)
        .select();
      if (error) fail(error);
      return data[0] || null;
    },
    async uploadBlob(path, bytes) {
      const { error } = await client.storage.from(BUCKET).upload(path, bytes, { upsert: true, contentType: 'application/octet-stream' });
      if (error) fail(error);
    },
    // A plain authenticated fetch: works the same on iPhone and web, and avoids Blob quirks.
    async downloadBlob(path) {
      const r = await fetch(`${url}/storage/v1/object/authenticated/${BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`, {
        headers: { Authorization: `Bearer ${await token()}`, apikey: anonKey },
      });
      if (!r.ok) throw new Error(`Couldn't download ${path} (${r.status})`);
      return new Uint8Array(await r.arrayBuffer());
    },
    async listBlobs(folder) {
      const out = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await client.storage.from(BUCKET).list(folder, { limit: 1000, offset });
        if (error) fail(error);
        out.push(...data.map((f) => f.name));
        if (data.length < 1000) return out;
      }
    },
    async registerDevice(pushToken, person) {
      const { error } = await client.from('devices').upsert({ token: pushToken, person, updated_at: new Date().toISOString() });
      if (error) fail(error);
    },
    async devicesFor(person) {
      const { data, error } = await client.from('devices').select('token').eq('person', person);
      if (error) fail(error);
      return data.map((d) => d.token);
    },
    subscribe(onRow, onState) {
      const channel = client
        .channel('phrases')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'phrases' }, (msg) => {
          if (msg.new && msg.new.id) onRow(msg.new);
        })
        .subscribe((state) => onState?.(state));
      return () => client.removeChannel(channel);
    },
  };
}
