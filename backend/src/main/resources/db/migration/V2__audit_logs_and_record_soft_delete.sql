-- V2: Nhật ký hệ thống (audit log) cho ADMIN + thông tin vô hiệu hóa mềm bệnh án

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
