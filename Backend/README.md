# TEG Thermodynamics Dashboard

## Project Structure
```
project/
├── backend/
│   ├── main.py            # FastAPI app — WebSocket + REST
│   ├── physics.py         # TEG physics engine
│   ├── serial_reader.py   # Arduino serial reader
│   └── requirements.txt
├── frontend/              # (coming next)
└── arduino/
    └── sensors.ino        # DS18B20 → Serial sketch
```

---

## Arduino Setup

### Step 1 — Wire the sensors
- All 5 DS18B20 data pins → Arduino **Digital Pin 2** (1-Wire bus)
- DS18B20 VCC → **5V**
- DS18B20 GND → **GND**
- **4.7kΩ pull-up resistor** between Pin 2 and 5V (required)

### Step 2 — Discover sensor addresses
1. Open `arduino/sensors.ino`
2. Set `#define DISCOVER_MODE true`
3. Upload to Arduino, open Serial Monitor at **9600 baud**
4. Note down the 8-byte address for each sensor
5. Assign addresses to `addr_T1` through `addr_T5` (physically label sensors!)
6. Set `#define DISCOVER_MODE false`
7. Re-upload

### Step 3 — Install Arduino Libraries
In Arduino IDE → Tools → Manage Libraries:
- `OneWire` by Paul Stoffregen
- `DallasTemperature` by Miles Burton

---

## Backend Setup

```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### API Endpoints

| Method | Endpoint       | Description                          |
|--------|----------------|--------------------------------------|
| GET    | /api/status    | Backend + Arduino connection status  |
| GET    | /api/last      | Last known live sensor reading       |
| POST   | /api/simulate  | Manual T1–T5 input → physics output  |
| WS     | /ws/live       | Live WebSocket stream                |

### Simulate Example
```bash
curl -X POST http://localhost:8000/api/simulate \
  -H "Content-Type: application/json" \
  -d '{"T1": 120, "T2": 95, "T3": 70, "T4": 50, "T5": 25}'
```

---

## Physics Model

| Parameter              | Value              |
|------------------------|--------------------|
| Seebeck Coefficient α  | 0.053 V/K          |
| TEG Internal Resistance| 4 Ω                |
| Load Resistor          | 10 Ω               |
| Fan Resistance (5V)    | ~41.67 Ω           |
| R_load (fan ∥ resistor)| ~8.05 Ω            |
| Buck Min Input         | 7V                 |
| Fan Stall RPM          | 1500 RPM           |
| Fan Max RPM            | 5000 RPM           |
| ΔT threshold (spin)    | ~66°C              |

**Segments:**
- Segment 1: T1 → T5
- Segment 2: T2 → T5
- Segment 3: T3 → T5
- Segment 4: T4 → T5
