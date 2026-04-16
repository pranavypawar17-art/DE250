# serial_reader.py
# Reads DS18B20 temperature data from Arduino over USB Serial
# Expected Arduino serial format (one line per reading):
#   T1:25.50,T2:45.00,T3:60.25,T4:75.10,T5:22.30

import asyncio
import logging
from typing import Callable, Optional

import serial
import serial.tools.list_ports

logger = logging.getLogger(__name__)

# ─── Config ──────────────────────────────────────────────────────────────────
DEFAULT_BAUD_RATE   = 9600
READ_INTERVAL_S     = 0.5        # how often to poll serial (seconds)
SERIAL_TIMEOUT_S    = 2.0        # serial read timeout


def find_arduino_port() -> Optional[str]:
    """
    Auto-detect Arduino Uno on available serial ports.
    Looks for USB VID matching Arduino (2341) or common USB-Serial chips.
    """
    ports = serial.tools.list_ports.comports()
    for port in ports:
        desc = (port.description or "").lower()
        hwid = (port.hwid or "").lower()
        if any(keyword in desc or keyword in hwid for keyword in
               ["arduino", "uno", "2341", "ch340", "ch341", "cp210", "ftdi"]):
            logger.info(f"Arduino detected on port: {port.device}")
            return port.device

    # Fallback: return first available port if only one exists
    if len(ports) == 1:
        logger.warning(f"No Arduino detected by name, using only available port: {ports[0].device}")
        return ports[0].device

    logger.error("No Arduino port found. Available ports: %s", [p.device for p in ports])
    return None


def parse_serial_line(line: str) -> Optional[list[float]]:
    """
    Parse a CSV temperature line from Arduino.
    Expected format: T1:25.50,T2:45.00,T3:60.25,T4:75.10,T5:22.30

    Returns list of 5 floats [T1, T2, T3, T4, T5] or None if parse fails.
    """
    try:
        line = line.strip()
        if not line:
            return None

        parts = line.split(",")
        if len(parts) != 5:
            logger.warning(f"Expected 5 values, got {len(parts)}: {line}")
            return None

        temps = []
        for part in parts:
            key, value = part.split(":")
            temps.append(float(value.strip()))

        return temps

    except Exception as e:
        logger.warning(f"Failed to parse serial line '{line}': {e}")
        return None


class SerialReader:
    """
    Async serial reader that continuously polls Arduino and
    calls a callback with parsed temperature data.
    """

    def __init__(
        self,
        port: Optional[str] = None,
        baud_rate: int = DEFAULT_BAUD_RATE,
        on_data: Optional[Callable[[list[float]], None]] = None,
    ):
        self.port      = port or find_arduino_port()
        self.baud_rate = baud_rate
        self.on_data   = on_data
        self._serial   : Optional[serial.Serial] = None
        self._running  = False
        self._last_temps: Optional[list[float]] = None

    @property
    def is_connected(self) -> bool:
        return self._serial is not None and self._serial.is_open

    @property
    def last_temps(self) -> Optional[list[float]]:
        return self._last_temps

    def connect(self) -> bool:
        """Open serial connection. Returns True on success."""
        if not self.port:
            logger.error("No serial port configured.")
            return False
        try:
            self._serial = serial.Serial(
                port=self.port,
                baudrate=self.baud_rate,
                timeout=SERIAL_TIMEOUT_S,
            )
            # Flush any stale data
            self._serial.reset_input_buffer()
            logger.info(f"Serial connected: {self.port} @ {self.baud_rate} baud")
            return True
        except serial.SerialException as e:
            logger.error(f"Failed to open serial port {self.port}: {e}")
            return False

    def disconnect(self):
        """Close serial connection."""
        self._running = False
        if self._serial and self._serial.is_open:
            self._serial.close()
            logger.info("Serial disconnected.")

    async def run(self):
        """
        Async loop: reads serial lines, parses temps, triggers callback.
        Runs until disconnect() is called.
        """
        if not self.is_connected:
            if not self.connect():
                logger.error("Cannot start serial reader — no connection.")
                return

        self._running = True
        logger.info("Serial reader loop started.")

        while self._running:
            try:
                if self._serial.in_waiting > 0:
                    raw = self._serial.readline().decode("utf-8", errors="ignore")
                    temps = parse_serial_line(raw)
                    if temps:
                        self._last_temps = temps
                        if self.on_data:
                            self.on_data(temps)
                else:
                    # Yield control when no data available
                    await asyncio.sleep(READ_INTERVAL_S)

            except serial.SerialException as e:
                logger.error(f"Serial read error: {e}")
                await asyncio.sleep(2.0)   # wait before retry

            except Exception as e:
                logger.error(f"Unexpected error in serial loop: {e}")
                await asyncio.sleep(1.0)

        logger.info("Serial reader loop stopped.")
