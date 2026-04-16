import { useState, useEffect, useRef, useCallback } from 'react'

const WS_URL = (import.meta.env.VITE_WS_URL) || 'ws://localhost:8000/ws/live'
const PING_INTERVAL_MS = 8000
const RECONNECT_DELAY_MS = 3000

/**
 * useWebSocket — manages a WebSocket connection to the backend live stream.
 * Returns:
 *   data   – latest parsed JSON payload (or null)
 *   status – 'connecting' | 'connected' | 'disconnected'
 *   lastTs – timestamp string of last received message
 */
export function useWebSocket() {
  const [data, setData] = useState(null)
  const [status, setStatus] = useState('connecting')
  const [lastTs, setLastTs] = useState(null)

  const wsRef        = useRef(null)
  const pingRef      = useRef(null)
  const reconnectRef = useRef(null)
  const mountedRef   = useRef(true)

  const connect = useCallback(() => {
    if (!mountedRef.current) return

    try {
      setStatus('connecting')
      const ws = new WebSocket(WS_URL)
      wsRef.current = ws

      ws.onopen = () => {
        if (!mountedRef.current) return
        setStatus('connected')
        clearTimeout(reconnectRef.current)

        pingRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) ws.send('ping')
        }, PING_INTERVAL_MS)
      }

      ws.onmessage = (e) => {
        if (!mountedRef.current) return
        if (e.data === 'pong') return
        try {
          setData(JSON.parse(e.data))
          setLastTs(new Date().toLocaleTimeString())
        } catch {
          // ignore malformed frames
        }
      }

      ws.onclose = () => {
        if (!mountedRef.current) return
        setStatus('disconnected')
        clearInterval(pingRef.current)
        reconnectRef.current = setTimeout(connect, RECONNECT_DELAY_MS)
      }

      ws.onerror = () => ws.close()
    } catch {
      setStatus('disconnected')
      reconnectRef.current = setTimeout(connect, RECONNECT_DELAY_MS)
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    connect()
    return () => {
      mountedRef.current = false
      clearInterval(pingRef.current)
      clearTimeout(reconnectRef.current)
      wsRef.current?.close()
    }
  }, [connect])

  return { data, status, lastTs }
}
