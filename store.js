/* Store: docs/logs abstraction.
 *  - remote mode: Supabase (docs + logs tables, realtime postgres_changes, broadcast channels)
 *  - local mode : localStorage (+ BroadcastChannel so two tabs can test realtime/online features)
 *  Docs are cached locally; remote writes that fail (offline) are queued and retried. */
(function (root) {
  'use strict';
  const clone = o => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
  const now = () => new Date().toISOString();

  function makeStore(opt) {
    const prefix = opt.prefix || 'tcb:';
    const remoteCfg = opt.remote; // {url, key} or null
    let client = null;
    const cache = {}; // id -> {data, updated_at}
    const listeners = [];
    let bc = null;
    const S = { mode: remoteCfg ? 'remote' : 'local', online: true, prefix };

    // ---- local persistence ----
    const LK = id => prefix + 'doc:' + id;
    function lget(id) { try { const v = localStorage.getItem(LK(id)); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
    function lset(id, rec) { localStorage.setItem(LK(id), JSON.stringify(rec)); }
    function lids() {
      const out = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(prefix + 'doc:')) out.push(k.slice((prefix + 'doc:').length)); }
      return out;
    }
    const QK = prefix + 'queue';
    function queue() { try { return JSON.parse(localStorage.getItem(QK) || '[]'); } catch (e) { return []; } }
    function setQueue(q) { localStorage.setItem(QK, JSON.stringify(q)); }

    function emit(id, rec, origin) { listeners.forEach(fn => { try { fn(id, rec ? clone(rec.data) : null, origin); } catch (e) { console.error(e); } }); }

    S.init = async function () {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel(prefix + 'docs');
        bc.onmessage = ev => {
          const { id } = ev.data || {};
          if (!id) return;
          if (S.mode === 'local') { const rec = lget(id); if (rec) cache[id] = rec; else delete cache[id]; emit(id, rec, 'other'); }
        };
      }
      if (S.mode === 'local') {
        lids().forEach(id => { cache[id] = lget(id); });
        return S;
      }
      // remote
      lids().forEach(id => { cache[id] = lget(id); }); // offline cache first
      try {
        let mod = opt.supabaseModule || (typeof window !== 'undefined' && window.supabase && window.supabase.createClient ? window.supabase : null);
        if (!mod) {
          for (const u of ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm', 'https://esm.sh/@supabase/supabase-js@2']) {
            try { mod = await import(u); break; } catch (e) { console.warn('supabase-js load failed', u); }
          }
        }
        if (!mod) throw new Error('supabase-js not available');
        client = mod.createClient(remoteCfg.url, remoteCfg.key, { realtime: { params: { eventsPerSecond: 20 } } });
        const { data, error } = await client.from('docs').select('id,data,updated_at');
        if (error) throw error;
        await flushQueue();
        const res = await client.from('docs').select('id,data,updated_at');
        (res.data || data).forEach(r => { cache[r.id] = { data: r.data, updated_at: r.updated_at }; lset(r.id, cache[r.id]); });
        client.channel('docs-changes').on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, payload => {
          const r = payload.new;
          if (!r || !r.id) return;
          const prev = cache[r.id];
          if (prev && prev.updated_at === r.updated_at) return; // own write
          cache[r.id] = { data: r.data, updated_at: r.updated_at };
          lset(r.id, cache[r.id]);
          emit(r.id, cache[r.id], 'remote');
        }).subscribe();
        S.online = true;
      } catch (e) {
        console.warn('remote init failed, working offline', e);
        S.online = false;
      }
      if (typeof window !== 'undefined') {
        window.addEventListener('online', () => flushQueue());
        setInterval(() => { if (queue().length) flushQueue(); }, 15000);
      }
      return S;
    };

    async function flushQueue() {
      if (!client) return;
      let q = queue();
      while (q.length) {
        const item = q[0];
        try {
          if (item.kind === 'doc') {
            const { error } = await client.from('docs').upsert({ id: item.id, data: item.data, updated_at: item.updated_at });
            if (error) throw error;
          } else if (item.kind === 'log') {
            const { error } = await client.from('logs').insert(item.row);
            if (error) throw error;
          }
          q.shift(); setQueue(q); S.online = true;
        } catch (e) { S.online = false; break; }
      }
    }

    S.get = id => (cache[id] ? clone(cache[id].data) : null);
    S.meta = id => (cache[id] ? cache[id].updated_at : null);
    S.ids = () => Object.keys(cache);

    async function fetchFresh(id) {
      if (S.mode === 'local') { const rec = lget(id); if (rec) cache[id] = rec; else delete cache[id]; return rec; }
      if (!client) return cache[id] || null;
      try {
        const { data, error } = await client.from('docs').select('id,data,updated_at').eq('id', id).maybeSingle();
        if (error) throw error;
        if (data) { cache[id] = { data: data.data, updated_at: data.updated_at }; lset(id, cache[id]); }
        return data ? cache[id] : (cache[id] || null);
      } catch (e) { S.online = false; return cache[id] || null; }
    }

    // put with optimistic concurrency. expected: updated_at seen when read (undefined = blind write)
    S.put = async function (id, data, expected) {
      const ts = now();
      const rec = { data: clone(data), updated_at: ts };
      if (S.mode === 'local') {
        const cur = lget(id);
        if (expected !== undefined && (cur ? cur.updated_at : null) !== expected) return { ok: false, conflict: true };
        lset(id, rec); cache[id] = rec;
        if (bc) bc.postMessage({ id });
        emit(id, rec, 'self');
        return { ok: true };
      }
      // remote
      if (client && S.online !== false) {
        try {
          if (expected !== undefined && expected !== null) {
            const { data: rows, error } = await client.from('docs').update({ data: rec.data, updated_at: ts }).eq('id', id).eq('updated_at', expected).select('updated_at');
            if (error) throw error;
            if (!rows || !rows.length) { await fetchFresh(id); return { ok: false, conflict: true }; }
            rec.updated_at = rows[0].updated_at;
          } else if (expected === null) {
            const { data: rows, error } = await client.from('docs').insert({ id, data: rec.data, updated_at: ts }).select('updated_at');
            if (error) { if (String(error.code) === '23505') { await fetchFresh(id); return { ok: false, conflict: true }; } throw error; }
            rec.updated_at = rows[0].updated_at;
          } else {
            const { data: rows, error } = await client.from('docs').upsert({ id, data: rec.data, updated_at: ts }).select('updated_at');
            if (error) throw error;
            rec.updated_at = rows[0].updated_at;
          }
          cache[id] = rec; lset(id, rec); emit(id, rec, 'self');
          return { ok: true };
        } catch (e) {
          if (e && e.code && String(e.code).match(/^[0-9A-Z]{5}$/) && String(e.code) !== '23505') console.warn(e);
          S.online = false;
        }
      }
      // offline: queue (last write wins on reconnect)
      const q = queue().filter(x => !(x.kind === 'doc' && x.id === id));
      q.push({ kind: 'doc', id, data: rec.data, updated_at: ts });
      setQueue(q);
      cache[id] = rec; lset(id, rec); emit(id, rec, 'self');
      return { ok: true, queued: true };
    };

    // read latest -> fn(data) -> write; retries on conflict ("再読込→再適用")
    S.mutate = async function (id, fn, dflt) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const rec = await fetchFresh(id);
        const base = rec ? clone(rec.data) : clone(dflt);
        const next = fn(base);
        if (next === false) return { ok: false, aborted: true, data: base };
        const r = await S.put(id, next === undefined ? base : next, rec ? rec.updated_at : null);
        if (r.ok) return { ok: true, data: next === undefined ? base : next };
      }
      return { ok: false, conflict: true };
    };

    S.remove = async function (id) {
      delete cache[id];
      localStorage.removeItem(LK(id));
      if (S.mode === 'remote' && client) { try { await client.from('docs').delete().eq('id', id); } catch (e) { /* ignore */ } }
      if (bc) bc.postMessage({ id });
    };

    S.subscribe = fn => { listeners.push(fn); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; };

    // ---- logs ----
    const LOGK = prefix + 'logs';
    function llogs() { try { return JSON.parse(localStorage.getItem(LOGK) || '[]'); } catch (e) { return []; } }
    S.log = async function (kind, player, data) {
      const row = { ts: now(), kind, player, data: data || {} };
      if (S.mode === 'local' || !client) {
        const l = llogs(); l.push(row); if (l.length > 20000) l.splice(0, l.length - 20000);
        localStorage.setItem(LOGK, JSON.stringify(l));
        if (S.mode === 'local') return;
      }
      try { const { error } = await client.from('logs').insert(row); if (error) throw error; }
      catch (e) { const q = queue(); q.push({ kind: 'log', row }); setQueue(q); }
    };
    S.logs = async function (filter) {
      filter = filter || {};
      if (S.mode === 'local' || !client) {
        return llogs().filter(r => (!filter.kind || r.kind === filter.kind) && (!filter.since || r.ts >= filter.since)).reverse();
      }
      let q = client.from('logs').select('ts,kind,player,data').order('ts', { ascending: false }).limit(filter.limit || 2000);
      if (filter.kind) q = q.eq('kind', filter.kind);
      if (filter.since) q = q.gte('ts', filter.since);
      const { data, error } = await q;
      return error ? [] : data;
    };
    S.importLogs = function (rows) {
      if (S.mode === 'local') localStorage.setItem(LOGK, JSON.stringify(rows || []));
    };

    // ---- realtime broadcast channels (online duel / lobby) ----
    S.channel = function (name, onMsg) {
      if (S.mode === 'remote' && client) {
        const ch = client.channel('tcb-' + name, { config: { broadcast: { self: false } } });
        ch.on('broadcast', { event: 'msg' }, ({ payload }) => onMsg(payload)).subscribe();
        return { send: m => ch.send({ type: 'broadcast', event: 'msg', payload: m }), close: () => client.removeChannel(ch) };
      }
      if (typeof BroadcastChannel === 'undefined') return { send() {}, close() {} };
      const b = new BroadcastChannel(prefix + 'ch:' + name);
      b.onmessage = ev => onMsg(ev.data);
      return { send: m => b.postMessage(m), close: () => b.close() };
    };

    S.pending = () => queue().length;
    S.exportAll = async function () {
      const docs = {};
      Object.keys(cache).forEach(id => { docs[id] = clone(cache[id].data); });
      const logs = await S.logs({ limit: 100000 });
      return { app: 'task-card-battle', version: 1, exportedAt: now(), mode: S.mode, docs, logs };
    };
    S.importAll = async function (dump) {
      if (!dump || !dump.docs) throw new Error('bad file');
      for (const id of Object.keys(dump.docs)) await S.put(id, dump.docs[id]);
      if (dump.logs) S.importLogs(dump.logs.slice().reverse());
    };
    S.wipeLocal = function () {
      const ks = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(prefix)) ks.push(k); }
      ks.forEach(k => localStorage.removeItem(k));
      Object.keys(cache).forEach(k => delete cache[k]);
    };
    return S;
  }
  root.makeStore = makeStore;
  if (typeof module === 'object' && module.exports) module.exports = makeStore;
})(typeof self !== 'undefined' ? self : this);
