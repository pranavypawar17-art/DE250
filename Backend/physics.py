# physics.py
# TEG Physics Engine — SP1848-27145
#
# Datasheet characterisation (SP1848-27145, ΔT = temperature differential):
#   ΔT (°C)  |  20    40    60    80    100
#   V_oc (V) |  0.97  1.80  2.40  3.60  4.80
#   I (mA)   |  225   368   469   558   669
#
# Seebeck coefficient α = V_oc / ΔT ≈ 0.048 V/K  (best fit from datasheet)
#
# Circuit: TEG → Fan directly (no buck converter)
#   Fan starts spinning when V_oc ≥ 2.0 V  (≈ ΔT 42 °C)
#   Fan at max RPM when V_oc = 4.8 V       (≈ ΔT 100 °C)
#   RPM is linearly interpolated between those two points.

# ─── TEG Constants ────────────────────────────────────────────────────────────
SEEBECK_COEFFICIENT = 0.048      # V/K  (fitted from SP1848-27145 datasheet)
TEG_INTERNAL_R      = 4.0        # Ω    internal resistance of TEG module

# ─── Fan constants (4010 5V) ──────────────────────────────────────────────────
FAN_VOLTAGE         = 5.0        # V    rated operating voltage
FAN_CURRENT         = 0.12       # A    rated current draw
FAN_RESISTANCE      = FAN_VOLTAGE / FAN_CURRENT   # ≈ 41.67 Ω

# ─── RPM linear model ─────────────────────────────────────────────────────────
FAN_START_VOLTAGE   = 2.0        # V    minimum V_oc for fan to spin  (ΔT ≈ 42 °C)
FAN_RATED_VOLTAGE   = 4.8        # V    V_oc at full RPM              (ΔT = 100 °C)
FAN_MAX_RPM         = 5000       # RPM  at rated voltage


def compute_segment(t_hot: float, t_cold: float) -> dict:
    """
    Compute TEG output for one segment (direct fan drive, no buck converter).

    RPM is linearly mapped from V_oc:
        V_oc < FAN_START_VOLTAGE  →  rpm = 0
        V_oc = FAN_RATED_VOLTAGE  →  rpm = FAN_MAX_RPM
        Linear interpolation in between.

    Args:
        t_hot  : hot-side temperature (°C)
        t_cold : cold-side temperature (°C)  — T5 in our setup

    Returns:
        dict with delta_t, voc, v_fan, power_w, rpm
    """
    delta_t = max(t_hot - t_cold, 0.0)

    # Open-circuit voltage (Seebeck effect, linear with ΔT)
    voc = SEEBECK_COEFFICIENT * delta_t

    # Terminal voltage across fan (voltage divider: TEG internal R + fan R)
    v_fan = voc * FAN_RESISTANCE / (TEG_INTERNAL_R + FAN_RESISTANCE)

    # Power delivered to fan
    power_w = (v_fan ** 2) / FAN_RESISTANCE

    # Linear RPM mapping
    if voc < FAN_START_VOLTAGE:
        rpm = 0.0
    elif voc >= FAN_RATED_VOLTAGE:
        rpm = float(FAN_MAX_RPM)
    else:
        ratio = (voc - FAN_START_VOLTAGE) / (FAN_RATED_VOLTAGE - FAN_START_VOLTAGE)
        rpm = ratio * FAN_MAX_RPM

    return {
        "delta_t" : round(delta_t, 2),
        "voc"     : round(voc, 3),
        "v_fan"   : round(v_fan, 3),
        "power_w" : round(power_w, 4),
        "rpm"     : round(rpm, 1),
    }


def compute_all_segments(temps: list[float]) -> dict:
    """
    Compute physics for all 4 TEG segments given [T1, T2, T3, T4, T5].

    Segments:
        Segment 1 : T1 (hot) → T5 (cold)
        Segment 2 : T2 (hot) → T5 (cold)
        Segment 3 : T3 (hot) → T5 (cold)
        Segment 4 : T4 (hot) → T5 (cold)
    """
    if len(temps) != 5:
        raise ValueError("Exactly 5 temperature values required: T1–T5")

    t1, t2, t3, t4, t5 = temps

    return {
        "temperatures": {
            "T1": round(t1, 2),
            "T2": round(t2, 2),
            "T3": round(t3, 2),
            "T4": round(t4, 2),
            "T5": round(t5, 2),
        },
        "segments": {
            "segment_1": compute_segment(t1, t5),
            "segment_2": compute_segment(t2, t5),
            "segment_3": compute_segment(t3, t5),
            "segment_4": compute_segment(t4, t5),
        },
    }
