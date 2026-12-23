"use client";

import * as React from "react";

type LiveTopic = "calls" | "appointments" | "notifications";
type Listener = (topics: LiveTopic[]) => void;

// Sekmede kaç bileşen dinlerse dinlesin sunucuya tek bağlantı açılır.
const listeners = new Set<Listener>();
let source: EventSource | null = null;
let connectedBefore = false;

function open() {
  if (source || typeof EventSource === "undefined") return;
  source = new EventSource("/api/live");
  source.onopen = () => {
    // Bağlantı kopukken olan değişiklikler kaçmasın
    if (connectedBefore) {
      listeners.forEach((l) => l(["calls", "appointments", "notifications"]));
    }
    connectedBefore = true;
  };
  source.onmessage = (event) => {
    try {
      const topics = JSON.parse(event.data) as LiveTopic[];
      listeners.forEach((l) => l(topics));
    } catch {
      // tanınmayan ileti
    }
  };
}

function closeIfIdle() {
  if (listeners.size > 0 || !source) return;
  source.close();
  source = null;
  connectedBefore = false;
}

/** Sunucudan ilgili konuda haber gelince callback çalışır. Art arda gelen haberler birleştirilir. */
export function useLiveEvents(topics: LiveTopic[], callback: () => void) {
  const callbackRef = React.useRef(callback);
  React.useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);
  const key = topics.join(",");

  React.useEffect(() => {
    const wanted = key.split(",");
    let timer: ReturnType<typeof setTimeout> | null = null;
    const listener: Listener = (incoming) => {
      if (timer || !incoming.some((t) => wanted.includes(t))) return;
      timer = setTimeout(() => {
        timer = null;
        callbackRef.current();
      }, 150);
    };
    listeners.add(listener);
    open();
    return () => {
      if (timer) clearTimeout(timer);
      listeners.delete(listener);
      // Sayfa geçişinde hemen kapatıp yeniden açmamak için kısa süre beklenir
      setTimeout(closeIfIdle, 1000);
    };
  }, [key]);
}
