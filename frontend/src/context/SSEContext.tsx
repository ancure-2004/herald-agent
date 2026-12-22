"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
} from "react";
import { env } from "@/config/env";

export type SSEEventHandler = (data: unknown, rawEvent: MessageEvent) => void;

interface SSEContextValue {
  subscribe: (eventType: string, handler: SSEEventHandler) => () => void;
}

const SSEContext = createContext<SSEContextValue | null>(null);

function parseEventData(event: MessageEvent): unknown {
  try {
    return JSON.parse(event.data);
  } catch {
    return event.data;
  }
}

export function SSEProvider({ children }: { children: React.ReactNode }) {
  const esRef = useRef<EventSource | null>(null);
  const listenersRef = useRef<Map<string, Set<SSEEventHandler>>>(new Map());
  const boundEventsRef = useRef<Map<string, EventListener>>(new Map());

  const attachEventListener = useCallback((es: EventSource, eventType: string) => {
    if (boundEventsRef.current.has(eventType)) return;
    const listener: EventListener = (event: Event) => {
      const msgEvent = event as MessageEvent;
      const handlers = listenersRef.current.get(eventType);
      if (!handlers || handlers.size === 0) return;
      const parsed = parseEventData(msgEvent);
      handlers.forEach((handler) => handler(parsed, msgEvent));
    };
    boundEventsRef.current.set(eventType, listener);
    es.addEventListener(eventType, listener);
  }, []);

  const subscribe = useCallback(
    (eventType: string, handler: SSEEventHandler) => {
      let handlers = listenersRef.current.get(eventType);
      if (!handlers) {
        handlers = new Set();
        listenersRef.current.set(eventType, handlers);
      }
      handlers.add(handler);

      if (esRef.current) {
        attachEventListener(esRef.current, eventType);
      }

      return () => {
        const current = listenersRef.current.get(eventType);
        if (!current) return;
        current.delete(handler);
        if (current.size === 0) {
          listenersRef.current.delete(eventType);
          const listener = boundEventsRef.current.get(eventType);
          if (listener && esRef.current) {
            esRef.current.removeEventListener(eventType, listener);
          }
          boundEventsRef.current.delete(eventType);
        }
      };
    },
    [attachEventListener]
  );

  useEffect(() => {
    let isCancelled = false;
    let retryCount = 0;
    let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;

    const boundEvents = boundEventsRef.current;

    const connect = () => {
      if (isCancelled) return;

      try {
        const es = new EventSource(`${env.NEXT_PUBLIC_API_BASE_URL}/api/events`);
        esRef.current = es;
        boundEventsRef.current.clear();

        es.onopen = () => {
          retryCount = 0;
        };

        // Re-attach any event types that already have active subscribers.
        listenersRef.current.forEach((_handlers, eventType) => {
          attachEventListener(es, eventType);
        });

        es.onerror = () => {
          if (isCancelled) return;
          es.close();
          if (esRef.current === es) {
            esRef.current = null;
          }
          boundEventsRef.current.clear();
          const delay = Math.min(1000 * Math.pow(2, retryCount), 30000);
          retryCount++;
          reconnectTimeout = setTimeout(connect, delay);
        };
      } catch {
        if (isCancelled) return;
        const delay = Math.min(1000 * Math.pow(2, retryCount), 30000);
        retryCount++;
        reconnectTimeout = setTimeout(connect, delay);
      }
    };

    connect();

    return () => {
      isCancelled = true;
      if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
      }
      if (esRef.current) {
        esRef.current.close();
        esRef.current = null;
      }
      boundEvents.clear();
    };
  }, [attachEventListener]);

  return <SSEContext.Provider value={{ subscribe }}>{children}</SSEContext.Provider>;
}

export function useSSEEvent(eventType: string, handler: SSEEventHandler): void {
  const ctx = useContext(SSEContext);
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  });

  useEffect(() => {
    if (!ctx) return;
    return ctx.subscribe(eventType, (data, rawEvent) => {
      handlerRef.current(data, rawEvent);
    });
  }, [ctx, eventType]);
}
