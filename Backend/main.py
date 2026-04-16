# main.py
# FastAPI Backend — TEG Thermodynamics Dashboard
# Endpoints:
#   WS  /ws/live          → streams live sensor data to frontend
#   GET /api/status       → backend + serial connection status
#   POST /api/simulate    → accepts manual T1–T5, returns computed physics
#   GET /api/last         → last known sensor reading

import asyncio
import json
import logging
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, validator

from physics import compute_all_segments
from serial_reader import SerialReader

# ─── Logging ─────────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

# ─── WebSocket Connection Manager ────────────────────────────────────────────
class ConnectionManager:
    """Manages all active WebSocket connections."""

    def __init__(self):
        self.active_connections: list[WebSocket] = []

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.active_connections.append(ws)
        logger.info(f"WS client connected. Total: {len(self.active_connections)}")

    def disconnect(self, ws: WebSocket):
        if ws in self.active_connections:
            self.active_connections.remove(ws)
        logger.info(f"WS client disconnected. Total: {len(self.active_connections)}")

    async def broadcast(self, data: dict):
        """Send data to all connected clients, remove dead connections."""
        dead = []
        for ws in self.active_connections:
            try:
                await ws.send_json(data)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)


manager   = ConnectionManager()
serial_rd : Optional[SerialReader] = None

# ─── Shared State ─────────────────────────────────────────────────────────────
last_payload: Optional[dict] = None   # last computed physics payload


def on_serial_data(temps: list[float]):
    """
    Callback fired by SerialReader when new data arrives.
    Computes physics and schedules a broadcast to all WS clients.
    """
    global last_payload
    try:
        payload = compute_all_segments(temps)
        payload["source"] = "live"
        last_payload = payload
        # Schedule broadcast in the running event loop
        loop = asyncio.get_event_loop()
        asyncio.run_coroutine_threadsafe(manager.broadcast(payload), loop)
    except Exception as e:
        logger.error(f"Error processing sensor data: {e}")


# ─── App Lifespan ─────────────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    """Start serial reader on startup, shut down cleanly on exit."""
    global serial_rd
    serial_rd = SerialReader(on_data=on_serial_data)

    if serial_rd.connect():
        asyncio.create_task(serial_rd.run())
        logger.info("Serial reader started.")
    else:
        logger.warning(
            "Arduino not found — live mode unavailable. "
            "Simulation mode still works."
        )

    yield  # ── app running ──

    if serial_rd:
        serial_rd.disconnect()
    logger.info("Backend shut down.")


# ─── FastAPI App ──────────────────────────────────────────────────────────────
app = FastAPI(
    title="TEG Thermodynamics Dashboard API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],       # tighten in production
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─── REST: Status ─────────────────────────────────────────────────────────────
@app.get("/api/status")
def get_status():
    """Returns backend and hardware connection status."""
    return {
        "backend"       : "online",
        "arduino"       : serial_rd.is_connected if serial_rd else False,
        "arduino_port"  : serial_rd.port if serial_rd else None,
        "ws_clients"    : len(manager.active_connections),
        "last_reading"  : last_payload is not None,
    }


# ─── REST: Last Reading ───────────────────────────────────────────────────────
@app.get("/api/last")
def get_last():
    """Returns the last known live sensor reading."""
    if last_payload is None:
        raise HTTPException(status_code=404, detail="No sensor data received yet.")
    return last_payload


# ─── REST: Simulation ─────────────────────────────────────────────────────────
class SimulationInput(BaseModel):
    T1: float = Field(..., ge=-50, le=300, description="Temperature sensor 1 (°C)")
    T2: float = Field(..., ge=-50, le=300, description="Temperature sensor 2 (°C)")
    T3: float = Field(..., ge=-50, le=300, description="Temperature sensor 3 (°C)")
    T4: float = Field(..., ge=-50, le=300, description="Temperature sensor 4 (°C)")
    T5: float = Field(..., ge=-50, le=300, description="Temperature sensor 5 — cold side (°C)")

    @validator("T1", "T2", "T3", "T4", "T5")
    def round_to_two(cls, v):
        return round(v, 2)


@app.post("/api/simulate")
def simulate(data: SimulationInput):
    """
    Accept manual temperature inputs and return computed TEG physics.
    Used by the Simulation page.
    """
    temps   = [data.T1, data.T2, data.T3, data.T4, data.T5]
    payload = compute_all_segments(temps)
    payload["source"] = "simulation"
    return payload


# ─── WebSocket: Live Stream ───────────────────────────────────────────────────
@app.websocket("/ws/live")
async def websocket_live(ws: WebSocket):
    """
    WebSocket endpoint — streams live TEG data to connected frontends.
    Data is pushed whenever the serial reader receives a new reading.
    """
    await manager.connect(ws)

    # Send last known payload immediately on connect (so UI isn't blank)
    if last_payload:
        await ws.send_json(last_payload)

    try:
        # Keep connection alive; data is pushed via manager.broadcast()
        while True:
            # Listen for any client messages (e.g. ping/pong or close)
            msg = await ws.receive_text()
            if msg == "ping":
                await ws.send_text("pong")

    except WebSocketDisconnect:
        manager.disconnect(ws)
    except Exception as e:
        logger.error(f"WS error: {e}")
        manager.disconnect(ws)
