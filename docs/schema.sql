-- HeartCare PostgreSQL Schema (12 tables)
-- Copy of backend/src/main/resources/db/migration/V1__init_schema.sql

CREATE TABLE users (
    id              BIGSERIAL PRIMARY KEY,
    email           VARCHAR(150) NOT NULL UNIQUE,
    phone           VARCHAR(15) UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    full_name       VARCHAR(120) NOT NULL,
    role            VARCHAR(20) NOT NULL CHECK (role IN ('PATIENT', 'DOCTOR', 'RECEPTIONIST', 'ADMIN')),
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE patients (
    id                  BIGSERIAL PRIMARY KEY,
    user_id             BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    date_of_birth       DATE,
    gender              VARCHAR(10) CHECK (gender IN ('MALE', 'FEMALE', 'OTHER')),
    blood_type          VARCHAR(5),
    allergies           TEXT,
    medical_history     TEXT,
    emergency_contact   VARCHAR(150),
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE specialties (
    id          BIGSERIAL PRIMARY KEY,
    code        VARCHAR(30) NOT NULL UNIQUE,
    name        VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE doctors (
    id                      BIGSERIAL PRIMARY KEY,
    user_id                 BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    specialty_id            BIGINT NOT NULL REFERENCES specialties(id),
    degree                  VARCHAR(100),
    experience_years        INT NOT NULL DEFAULT 0 CHECK (experience_years >= 0),
    bio                     TEXT,
    slot_duration_minutes   INT NOT NULL DEFAULT 30 CHECK (slot_duration_minutes IN (15, 20, 30, 45, 60)),
    is_active               BOOLEAN NOT NULL DEFAULT TRUE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE doctor_schedules (
    id          BIGSERIAL PRIMARY KEY,
    doctor_id   BIGINT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
    start_time  TIME NOT NULL,
    end_time    TIME NOT NULL CHECK (end_time > start_time),
    is_active   BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE doctor_absences (
    id              BIGSERIAL PRIMARY KEY,
    doctor_id       BIGINT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    absence_date    DATE NOT NULL,
    start_time      TIME,
    end_time        TIME,
    reason          VARCHAR(255)
);

CREATE TABLE appointments (
    id                  BIGSERIAL PRIMARY KEY,
    booking_code        VARCHAR(24) NOT NULL UNIQUE,
    patient_id          BIGINT NOT NULL REFERENCES patients(id),
    doctor_id           BIGINT NOT NULL REFERENCES doctors(id),
    slot_start          TIMESTAMPTZ NOT NULL,
    slot_end            TIMESTAMPTZ NOT NULL CHECK (slot_end > slot_start),
    status              VARCHAR(20) NOT NULL DEFAULT 'BOOKED'
                        CHECK (status IN ('BOOKED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
    symptom_note        TEXT,
    rescheduled_from_id BIGINT REFERENCES appointments(id),
    cancel_reason       TEXT,
    checked_in_at       TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX uq_doctor_slot_active
    ON appointments (doctor_id, slot_start)
    WHERE status <> 'CANCELLED';

CREATE INDEX idx_appointments_patient ON appointments (patient_id, slot_start DESC);
CREATE INDEX idx_appointments_doctor_date ON appointments (doctor_id, slot_start);

CREATE TABLE medical_records (
    id              BIGSERIAL PRIMARY KEY,
    appointment_id  BIGINT NOT NULL UNIQUE REFERENCES appointments(id),
    patient_id      BIGINT NOT NULL REFERENCES patients(id),
    doctor_id       BIGINT NOT NULL REFERENCES doctors(id),
    symptoms        TEXT,
    diagnosis       TEXT NOT NULL,
    clinical_notes  TEXT,
    follow_up_date  DATE,
    is_deleted      BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_medical_records_patient ON medical_records (patient_id, created_at DESC);

CREATE TABLE medicines (
    id              BIGSERIAL PRIMARY KEY,
    code            VARCHAR(30) NOT NULL UNIQUE,
    name            VARCHAR(150) NOT NULL,
    unit            VARCHAR(30) NOT NULL,
    default_dosage  VARCHAR(100),
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE prescription_items (
    id                  BIGSERIAL PRIMARY KEY,
    medical_record_id   BIGINT NOT NULL REFERENCES medical_records(id) ON DELETE CASCADE,
    medicine_id         BIGINT REFERENCES medicines(id),
    medicine_name       VARCHAR(150) NOT NULL,
    dosage              VARCHAR(100) NOT NULL,
    frequency           VARCHAR(100) NOT NULL,
    duration_days       INT NOT NULL CHECK (duration_days > 0),
    instructions        TEXT
);

CREATE TABLE ai_triage_logs (
    id                      BIGSERIAL PRIMARY KEY,
    patient_id              BIGINT REFERENCES patients(id),
    masked_symptoms         TEXT NOT NULL,
    suggested_specialty_id  BIGINT REFERENCES specialties(id),
    response_json           JSONB,
    is_emergency            BOOLEAN NOT NULL DEFAULT FALSE,
    used_fallback           BOOLEAN NOT NULL DEFAULT FALSE,
    latency_ms              INT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ai_summary_cache (
    id              BIGSERIAL PRIMARY KEY,
    patient_id      BIGINT NOT NULL REFERENCES patients(id),
    appointment_id  BIGINT REFERENCES appointments(id),
    source_hash     VARCHAR(64) NOT NULL,
    summary_json    JSONB NOT NULL,
    latency_ms      INT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ai_summary_lookup ON ai_summary_cache (patient_id, source_hash);

-- =====================================================================
-- V2 (v1.2): Nhật ký hệ thống + thông tin vô hiệu hóa mềm bệnh án
-- =====================================================================
CREATE TABLE audit_logs (
    id           BIGSERIAL PRIMARY KEY,
    actor_id     BIGINT,
    actor_email  VARCHAR(150),
    actor_role   VARCHAR(20),
    action       VARCHAR(50)  NOT NULL,
    entity_type  VARCHAR(50)  NOT NULL,
    entity_id    BIGINT,
    detail       TEXT,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_audit_logs_created ON audit_logs (created_at DESC);
CREATE INDEX idx_audit_logs_action ON audit_logs (action);

ALTER TABLE medical_records ADD COLUMN deleted_reason TEXT;
ALTER TABLE medical_records ADD COLUMN deleted_at TIMESTAMPTZ;
