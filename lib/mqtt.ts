"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import mqtt, { type MqttClient } from "mqtt";
import { chKey, topics, type NodeInfo, type RelayState, type Sched } from "./nodes";

export type ConnStatus = "connecting" | "connected" | "reconnecting" | "offline";

export interface MqttCred {
  url: string;
  username: string;
  password: string;
  topicRoot: string;
}

export interface LiveState {
  state: Record<string, RelayState>; // key: nodeXX/chN
  sched: Record<string, Sched>;
  online: Record<string, boolean>; // key: nodeXX
  info: Record<string, NodeInfo>;
}

const EMPTY: LiveState = { state: {}, sched: {}, online: {}, info: {} };

function without<T>(rec: Record<string, T>, k: string): Record<string, T> {
  if (!(k in rec)) return rec;
  const next = { ...rec };
  delete next[k];
  return next;
}

/** Terapkan satu pesan MQTT ke state. Payload kosong = retained dihapus. */
function reduce(prev: LiveState, root: string, topic: string, payload: string): LiveState {
  const parts = topic.split("/");
  const rootLen = root.split("/").length; // "sl-xxxx" = 1, "a/b" = 2
  const id = parts[rootLen];
  if (!id) return prev;

  if (parts.length === rootLen + 2) {
    const leaf = parts[rootLen + 1];
    if (leaf === "status") {
      if (!payload) return { ...prev, online: without(prev.online, id) };
      return { ...prev, online: { ...prev.online, [id]: payload === "online" } };
    }
    if (leaf === "info") {
      if (!payload) return { ...prev, info: without(prev.info, id) };
      try {
        return { ...prev, info: { ...prev.info, [id]: JSON.parse(payload) as NodeInfo } };
      } catch {
        return prev;
      }
    }
    return prev;
  }

  if (parts.length === rootLen + 3) {
    const m = /^ch([12])$/.exec(parts[rootLen + 1]);
    if (!m) return prev;
    const key = chKey(id, Number(m[1]));
    const leaf = parts[rootLen + 2];
    if (leaf === "state") {
      if (payload !== "ON" && payload !== "OFF") return { ...prev, state: without(prev.state, key) };
      return { ...prev, state: { ...prev.state, [key]: payload } };
    }
    if (leaf === "sched") {
      if (!payload) return { ...prev, sched: without(prev.sched, key) };
      try {
        const s = JSON.parse(payload) as Sched;
        return { ...prev, sched: { ...prev.sched, [key]: { en: !!s.en, on: s.on, off: s.off } } };
      } catch {
        return prev;
      }
    }
  }
  return prev;
}

/** Lebih lama dari ini di latar belakang, sambungan lama dianggap mati. */
const STALE_AFTER_MS = 5000;

type StateListener = (key: string, value: RelayState) => void;

export function useMqtt(cred: MqttCred | null) {
  const [status, setStatus] = useState<ConnStatus>("connecting");
  const [live, setLive] = useState<LiveState>(EMPTY);
  const clientRef = useRef<MqttClient | null>(null);
  const listeners = useRef(new Set<StateListener>());
  const rootRef = useRef("");
  const inFlight = useRef(new Set<(e: Error) => void>());
  const [epoch, setEpoch] = useState(0);

  useEffect(() => {
    if (!cred) return;
    const clientId = `web-${Math.random().toString(16).slice(2, 10)}`;
    const client = mqtt.connect(cred.url, {
      clientId,
      username: cred.username || undefined,
      password: cred.password || undefined,
      clean: true,
      keepalive: 30,
      reconnectPeriod: 3000,
      connectTimeout: 10000,
    });
    clientRef.current = client;
    rootRef.current = cred.topicRoot;
    setStatus("connecting");

    client.on("connect", () => {
      setStatus("connected");
      client.subscribe(topics.webSubscriptions.map((t) => `${cred.topicRoot}/${t}`), { qos: 0 });
    });
    client.on("reconnect", () => setStatus("reconnecting"));
    client.on("offline", () => setStatus("offline"));
    client.on("close", () => setStatus((s) => (s === "connected" ? "reconnecting" : s)));
    client.on("message", (topic, buf) => {
      const payload = buf.toString();
      setLive((prev) => reduce(prev, cred.topicRoot, topic, payload));
      if (topic.endsWith("/state") && (payload === "ON" || payload === "OFF")) {
        const p = topic.split("/");
        const key = `${p[p.length - 3]}/${p[p.length - 2]}`;
        listeners.current.forEach((fn) => fn(key, payload));
      }
    });

    const waiting = inFlight.current;
    return () => {
      clientRef.current = null;
      client.end(true);
      // Perintah yang belum terkirim tidak akan pernah dibalas oleh sambungan yang ditutup.
      waiting.forEach((fail) => fail(new Error("MQTT terputus")));
      waiting.clear();
    };
  }, [cred, epoch]);

  // iPhone membekukan WebSocket saat aplikasi di latar belakang, dan sesudahnya sambungan
  // masih mengaku hidup. Begitu dibuka lagi, sambung baru supaya status lampu pasti benar.
  useEffect(() => {
    let hiddenAt = 0;
    const renew = () => setEpoch((n) => n + 1);
    const onVisible = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      const stale = hiddenAt > 0 && Date.now() - hiddenAt > STALE_AFTER_MS;
      hiddenAt = 0;
      if (stale || !clientRef.current?.connected) renew();
    };
    const onPageShow = (e: PageTransitionEvent) => e.persisted && renew();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("online", renew);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("online", renew);
    };
  }, []);

  const publish = useCallback(
    (topic: string, payload: string, opts: { qos: 0 | 1; retain: boolean }) =>
      new Promise<void>((resolve, reject) => {
        const c = clientRef.current;
        if (!c || !c.connected) return reject(new Error("MQTT tidak terhubung"));
        inFlight.current.add(reject);
        c.publish(`${rootRef.current}/${topic}`, payload, opts, (err) => {
          inFlight.current.delete(reject);
          if (err) reject(err);
          else resolve();
        });
      }),
    [],
  );

  const onState = useCallback((fn: StateListener) => {
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  return { status, live, publish, onState };
}
