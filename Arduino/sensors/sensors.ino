// sensors.ino
// Arduino Uno — 5x DS18B20 Temperature Sensors
// Reads all sensors and outputs CSV over Serial
// Output format: T1:25.50,T2:45.00,T3:60.25,T4:75.10,T5:22.30
//
// Wiring:
//   DS18B20 Data pin → Arduino Digital Pin 2 (all 5 sensors on same 1-Wire bus)
//   DS18B20 VCC      → 5V
//   DS18B20 GND      → GND
//   4.7kΩ pull-up resistor between Data and VCC (required for 1-Wire)
//
// Libraries required (install via Arduino Library Manager):
//   - OneWire        by Paul Stoffregen
//   - DallasTemperature by Miles Burton

#include <OneWire.h>
#include <DallasTemperature.h>

// ── Pin Configuration ────────────────────────────────────────────────────────
#define ONE_WIRE_BUS 2          // All DS18B20 data pins connected here

// ── Timing ───────────────────────────────────────────────────────────────────
#define READ_INTERVAL_MS 1000    // Send reading every 500ms

// ── 1-Wire Setup ─────────────────────────────────────────────────────────────
OneWire           oneWire(ONE_WIRE_BUS);
DallasTemperature sensors(&oneWire);

// ── Sensor Addresses ─────────────────────────────────────────────────────────
// After first run with DISCOVER_MODE = true, note down addresses and fill below
// Then set DISCOVER_MODE = false for normal operation
#define DISCOVER_MODE false

DeviceAddress sensorAddresses[5];   // will hold up to 5 addresses
int           sensorCount = 0;

// ── Hardcoded sensor addresses (fill after discovery) ────────────────────────
// Format: {0x28, 0xFF, ...}
DeviceAddress addr_T1 = {0x28, 0x2E, 0xEB, 0x57, 0x04, 0xE1, 0x3C, 0x7D}; // Center
DeviceAddress addr_T2 = {0x28, 0x2B, 0x0A, 0x57, 0x04, 0xE1, 0x3C, 0x81}; // Top
DeviceAddress addr_T3 = {0x28, 0xB6, 0x21, 0x57, 0x04, 0xE1, 0x3C, 0xF2}; // Bottom
DeviceAddress addr_T4 = {0x28, 0x3D, 0x1A, 0x57, 0x04, 0xE1, 0x3C, 0x14}; // Left
DeviceAddress addr_T5 = {0x28, 0x8B, 0xCC, 0x57, 0x04, 0xE1, 0x3C, 0x63}; // Right

// ── Helper: Print device address to Serial ───────────────────────────────────
void printAddress(DeviceAddress addr) {
  for (uint8_t i = 0; i < 8; i++) {
    if (addr[i] < 16) Serial.print("0");
    Serial.print(addr[i], HEX);
    if (i < 7) Serial.print(":");
  }
}


void setup() {
  Serial.begin(9600);
  sensors.begin();
  sensors.setResolution(12);    // 12-bit resolution (0.0625°C precision)

  Serial.println("TEG Temperature Sensor System Starting...");
  Serial.print("Sensors found on bus: ");
  Serial.println(sensors.getDeviceCount());

  if (DISCOVER_MODE) {
    // ── Discovery Mode: enumerate all connected sensors ──────────────────────
    Serial.println("=== DISCOVERY MODE ===");
    Serial.println("Copy these addresses into the sketch:");
    sensorCount = sensors.getDeviceCount();
    for (int i = 0; i < sensorCount && i < 5; i++) {
      if (sensors.getAddress(sensorAddresses[i], i)) {
        Serial.print("Sensor ");
        Serial.print(i + 1);
        Serial.print(": {0x");
        for (uint8_t b = 0; b < 8; b++) {
          if (sensorAddresses[i][b] < 16) Serial.print("0");
          Serial.print(sensorAddresses[i][b], HEX);
          if (b < 7) Serial.print(", 0x");
        }
        Serial.println("}");
      }
    }
    Serial.println("=== Set DISCOVER_MODE false after noting addresses ===");
  }
}


void loop() {
  if (DISCOVER_MODE) {
    // In discovery mode, just print temps by index (not by address)
    sensors.requestTemperatures();
    Serial.print("Temps: ");
    for (int i = 0; i < sensors.getDeviceCount() && i < 5; i++) {
      Serial.print("S");
      Serial.print(i + 1);
      Serial.print("=");
      Serial.print(sensors.getTempCByIndex(i), 2);
      if (i < sensors.getDeviceCount() - 1) Serial.print(" | ");
    }
    Serial.println();
    delay(READ_INTERVAL_MS);
    return;
  }

  // ── Normal Operation: read by address for consistent T1–T5 mapping ─────────
  sensors.requestTemperatures();

  float t1 = sensors.getTempC(addr_T1);
  float t2 = sensors.getTempC(addr_T2);
  float t3 = sensors.getTempC(addr_T3);
  float t4 = sensors.getTempC(addr_T4);
  float t5 = sensors.getTempC(addr_T5);

  // Check for sensor errors (-127 = not found, 85 = power-on default)
  bool error = (t1 == DEVICE_DISCONNECTED_C || t2 == DEVICE_DISCONNECTED_C ||
                t3 == DEVICE_DISCONNECTED_C || t4 == DEVICE_DISCONNECTED_C ||
                t5 == DEVICE_DISCONNECTED_C);

  if (error) {
    Serial.println("ERROR:SENSOR_DISCONNECTED");
  } else {
    // Output in expected format: T1:xx.xx,T2:xx.xx,T3:xx.xx,T4:xx.xx,T5:xx.xx
    Serial.print("T1:"); Serial.print(t1, 2);
    Serial.print(",T2:"); Serial.print(t2, 2);
    Serial.print(",T3:"); Serial.print(t3, 2);
    Serial.print(",T4:"); Serial.print(t4, 2);
    Serial.print(",T5:"); Serial.print(t5, 2);
    Serial.println();
  }

  delay(READ_INTERVAL_MS);
}
