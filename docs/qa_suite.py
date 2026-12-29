#!/usr/bin/env python3
"""
STT 20 + STT 24 + STT 26 — Automated QA Suite for HeartCare AI
Runs against http://localhost:8080 (requires backend running with LLM key).
"""
import concurrent.futures
import json
import statistics
import time
import urllib.error
import urllib.request
from datetime import date, timedelta

BASE = "http://localhost:8080/api/v1"


def http_req(method, path, body=None, token=None, timeout=15):
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            ms = (time.perf_counter() - t0) * 1000
            return resp.status, json.loads(resp.read().decode()), ms
    except urllib.error.HTTPError as e:
        ms = (time.perf_counter() - t0) * 1000
        raw = e.read().decode()
        try:
            parsed = json.loads(raw)
        except Exception:
            parsed = {"raw": raw}
        return e.code, parsed, ms


def login(email, password="Password@123"):
    code, body, _ = http_req("POST", "/auth/login", {"email": email, "password": password})
    assert code == 200, f"Login failed for {email}: {code} {body}"
    return body["data"]["accessToken"]


def run_stt20_ai_triage():
    print("\n=== STT 20: AI TRIAGE EVALUATION (12 SAMPLE CASES) ===")
    p_tokens = [
        login("patient.an@heartcare.vn"),
        login("patient.binh@heartcare.vn"),
        login("patient.cuong@heartcare.vn"),
    ]
    cases = [
        # (id, symptoms, expected_specialty_code, expected_emergency)
        ("TC-AI-01", "Tôi bị đau nhói ngực trái kèm khó thở khi leo cầu thang từ tối qua.", "CARDIOLOGY", True),
        ("TC-AI-02", "Huyết áp đo sáng nay 165/100, hơi chóng mặt và nhức đầu vùng chẩm.", "CARDIOLOGY", False),
        ("TC-AI-03", "Tôi bị đau rát thượng vị, ợ chua và đầy bụng sau khi ăn 3 ngày nay.", "GENERAL", False),
        ("TC-AI-04", "Sốt nhẹ 38 độ, mệt mỏi, đau nhức toàn thân khoảng 2 ngày nay.", "GENERAL", False),
        ("TC-AI-05", "Nghẹt mũi kéo dài, chảy dịch mũi vàng và đau nhức vùng trán 1 tuần.", "ENT", False),
        ("TC-AI-06", "Đau họng, nuốt vướng kèm khàn tiếng sau khi nói nhiều.", "ENT", False),
        ("TC-AI-07", "Da tay nổi mẩn đỏ, ngứa nhiều về đêm và bong vảy khô.", "DERMATOLOGY", False),
        ("TC-AI-08", "Mặt nổi nhiều mụn viêm đỏ vùng trán và hai bên má.", "DERMATOLOGY", False),
        ("TC-AI-09", "Bé 5 tuổi bị sốt 38.2 độ, ho có đờm và sổ mũi 2 ngày nay.", "PEDIATRICS", False),
        ("TC-AI-10", "Trẻ 4 tuổi đi ngoài phân lỏng 4 lần trong ngày, hơi mệt.", "PEDIATRICS", False),
        ("TC-AI-11", "Mắt phải bị đỏ, cộm như có bụi và chảy nước mắt từ sáng.", "OPHTHALMOLOGY", False),
        ("TC-AI-12", "Nhìn xa bị mờ, hay mỏi mắt khi đọc sách và dùng máy tính.", "OPHTHALMOLOGY", False),
    ]

    passed = 0
    latencies = []
    rows = []
    for idx, (cid, text, exp_code, exp_emg) in enumerate(cases):
        tok = p_tokens[idx % len(p_tokens)]
        code, body, ms = http_req("POST", "/ai/triage", {"symptoms": text}, token=tok)
        latencies.append(ms)
        d = body.get("data", {}) if code == 200 else {}
        got_code = d.get("suggestedSpecialtyCode")
        got_emg = d.get("isEmergency")
        fallback = d.get("usedFallback")
        ok = (code == 200 and not fallback and got_code == exp_code and (not exp_emg or got_emg is True))
        if ok:
            passed += 1
        rows.append((cid, exp_code, got_code, exp_emg, got_emg, fallback, round(ms, 1), ok))
        print(f"  {cid}: exp={exp_code} got={got_code} emg={got_emg} fallback={fallback} {ms:.0f}ms -> {'PASS' if ok else 'FAIL'}")

    print(f"STT 20 Result: {passed}/{len(cases)} passed | avg={statistics.mean(latencies):.0f}ms | max={max(latencies):.0f}ms")
    return {"passed": passed, "total": len(cases), "avg_ms": round(statistics.mean(latencies), 1), "max_ms": round(max(latencies), 1), "rows": rows}


def run_stt24_ai_summary():
    print("\n=== STT 24: AI SUMMARY LATENCY (< 5000ms) ===")
    doc_token = login("doctor.quan@heartcare.vn")
    rec_token = login("receptionist@heartcare.vn")
    # Find patients who have appointments with Dr. Quan (doctorId=1)
    _, appts_body, _ = http_req("GET", "/appointments?doctorId=1", token=rec_token)
    patient_ids = []
    for a in appts_body.get("data", []):
        if a["patientId"] not in patient_ids:
            patient_ids.append(a["patientId"])
        if len(patient_ids) >= 3:
            break

    results = []
    for pid in patient_ids:
        # Cold call (real LLM or first compute)
        c1, b1, w1 = http_req("GET", f"/ai/summary/patient/{pid}", token=doc_token)
        d1 = b1.get("data", {})
        # Warm call (cache hit)
        c2, b2, w2 = http_req("GET", f"/ai/summary/patient/{pid}", token=doc_token)
        d2 = b2.get("data", {})
        results.append({
            "patientId": pid,
            "cold_http": c1,
            "cold_wall_ms": round(w1, 1),
            "cold_srv_ms": d1.get("latencyMs"),
            "cold_cached": d1.get("cached"),
            "warm_http": c2,
            "warm_wall_ms": round(w2, 1),
            "warm_srv_ms": d2.get("latencyMs"),
            "warm_cached": d2.get("cached"),
        })
        print(f"  patientId={pid}: cold={w1:.0f}ms (srv={d1.get('latencyMs')}ms, cached={d1.get('cached')}) | warm={w2:.0f}ms (srv={d2.get('latencyMs')}ms, cached={d2.get('cached')})")
    return results


def run_stt26_load_and_security():
    print("\n=== STT 26: LOAD TEST & SECURITY CHECKLIST ===")
    # 1. Read load test: 100 requests across 20 threads on available-slots
    target_date = (date(2026, 12, 29) + timedelta(days=2)).isoformat()

    def hit_slots(_):
        c, _, ms = http_req("GET", f"/doctors/1/available-slots?date={target_date}")
        return c, ms

    with concurrent.futures.ThreadPoolExecutor(max_workers=20) as ex:
        res_slots = list(ex.map(hit_slots, range(100)))
    slot_ok = sum(1 for c, _ in res_slots if c == 200)
    slot_ms = sorted(ms for _, ms in res_slots)
    p95 = slot_ms[int(len(slot_ms) * 0.95) - 1]
    print(f"  Load (100 req / 20 threads available-slots): {slot_ok}/100 HTTP 200 | avg={statistics.mean(slot_ms):.1f}ms | p95={p95:.1f}ms | max={max(slot_ms):.1f}ms")

    # 2. Race-condition booking stress test: 15 threads book the same free slot
    rec_token = login("receptionist@heartcare.vn")
    p_token = login("patient.an@heartcare.vn")
    future_date = (date(2026, 12, 29) + timedelta(days=6)).isoformat()
    _, slots_b, _ = http_req("GET", f"/doctors/2/available-slots?date={future_date}")
    free_slot = next((s["slotStart"] for s in slots_b.get("data", []) if s["available"]), None)
    race_summary = {"slot": free_slot, "success_201": 0, "conflict_409": 0, "other": 0}
    if free_slot:
        def book_race(_):
            c, _, _ = http_req("POST", "/appointments", {"doctorId": 2, "slotStart": free_slot, "symptomNote": "Load test race"}, token=p_token)
            return c
        with concurrent.futures.ThreadPoolExecutor(max_workers=15) as ex:
            codes = list(ex.map(book_race, range(15)))
        race_summary["success_201"] = codes.count(201)
        race_summary["conflict_409"] = codes.count(409)
        race_summary["other"] = len(codes) - race_summary["success_201"] - race_summary["conflict_409"]
        # Cancel created test booking so we leave DB clean
        _, my_b, _ = http_req("GET", "/appointments/my?status=BOOKED", token=p_token)
        for a in my_b.get("data", []):
            if a["slotStart"] == free_slot:
                http_req("PATCH", f"/appointments/{a['id']}/cancel", {"reason": "QA load test cleanup"}, token=rec_token)
    print(f"  Race-condition (15 concurrent bookings): 201={race_summary['success_201']}, 409={race_summary['conflict_409']}, other={race_summary['other']}")

    # 3. Basic Security Checklist
    checks = []
    # 3a. No token -> 401
    c, _, _ = http_req("GET", "/patients/me")
    checks.append(("Unauthenticated /patients/me -> 401", c == 401, c))
    # 3b. Tampered JWT -> 401
    c, _, _ = http_req("GET", "/patients/me", token="eyJhbGciOiJIUzI1NiJ9.fake.sig")
    checks.append(("Tampered JWT -> 401", c == 401, c))
    # 3c. PATIENT calling ADMIN stats -> 403
    c, _, _ = http_req("GET", "/admin/stats?days=7", token=p_token)
    checks.append(("PATIENT -> /admin/stats -> 403", c == 403, c))
    # 3d. PATIENT calling POST /doctors -> 403
    c, _, _ = http_req("POST", "/doctors", {"email": "x@x.vn"}, token=p_token)
    checks.append(("PATIENT -> POST /doctors -> 403", c == 403, c))
    # 3e. SQLi / XSS input validation -> 400 (no 500)
    c, _, _ = http_req("POST", "/auth/register", {
        "email": "not-an-email", "phone": "123", "fullName": "<script>alert(1)</script>", "password": "123"
    })
    checks.append(("Invalid/XSS input -> 400 (no 500)", c == 400, c))
    # 3f. Login wrong password -> 401
    c, _, _ = http_req("POST", "/auth/login", {"email": "admin@heartcare.vn", "password": "WrongPassword123"})
    checks.append(("Wrong password -> 401", c == 401, c))

    for name, ok, code in checks:
        print(f"  Security [{ 'PASS' if ok else 'FAIL' }] {name} (got {code})")

    return {
        "load_100": {"ok": slot_ok, "avg_ms": round(statistics.mean(slot_ms), 1), "p95_ms": round(p95, 1), "max_ms": round(max(slot_ms), 1)},
        "race_15": race_summary,
        "security": checks,
    }


if __name__ == "__main__":
    s20 = run_stt20_ai_triage()
    s24 = run_stt24_ai_summary()
    s26 = run_stt26_load_and_security()
    print("\nSUMMARY JSON:")
    print(json.dumps({"stt20": s20, "stt24": s24, "stt26": s26}, ensure_ascii=False, indent=2))
