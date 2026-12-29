package com.heartcare;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.heartcare.domain.entity.Doctor;
import com.heartcare.domain.entity.Patient;
import com.heartcare.domain.repository.DoctorRepository;
import com.heartcare.domain.repository.PatientRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.*;
import java.util.List;
import java.util.Map;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Kiểm thử các chức năng bổ sung: lễ tân đặt/đổi lịch hộ, lịch làm việc, ngày nghỉ, bác sĩ sửa bệnh án,
 *  AI kiểm tra đơn thuốc, phân quyền hồ sơ, admin thống kê & nhật ký. */
@SpringBootTest
@AutoConfigureMockMvc
class HeartCareFeatureIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private DoctorRepository doctorRepository;
    @Autowired private PatientRepository patientRepository;

    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private String token(String email) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", email, "password", "Password@123"))))
                .andExpect(status().isOk()).andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).path("data").path("accessToken").asText();
    }

    private JsonNode body(MvcResult r) throws Exception {
        return objectMapper.readTree(r.getResponse().getContentAsString());
    }

    private Doctor doctorByEmail(String email) {
        return doctorRepository.findAllWithDetails().stream().filter(d -> d.getUser().getEmail().equals(email)).findFirst().orElseThrow();
    }

    private Patient patientAn() {
        return patientRepository.searchActive("patient.an@heartcare.vn").stream()
                .filter(p -> p.getUser().getEmail().equals("patient.an@heartcare.vn")).findFirst().orElseThrow();
    }

    @Test
    void receptionistBooksReschedulesAndFiltersAppointments() throws Exception {
        String rec = token("receptionist@heartcare.vn");
        Doctor quan = doctorByEmail("doctor.quan@heartcare.vn");
        Long patientId = patientAn().getId();
        LocalDate wed = LocalDate.now(ZONE).plusWeeks(2).with(DayOfWeek.WEDNESDAY);
        Instant s1 = ZonedDateTime.of(wed, LocalTime.of(8, 30), ZONE).toInstant();
        Instant s2 = ZonedDateTime.of(wed, LocalTime.of(9, 30), ZONE).toInstant();

        MvcResult booked = mockMvc.perform(post("/api/v1/appointments")
                        .header("Authorization", "Bearer " + rec)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "doctorId", quan.getId(), "slotStart", s1.toString(), "patientId", patientId))))
                .andExpect(status().isCreated()).andReturn();
        long apptId = body(booked).path("data").path("id").asLong();

        mockMvc.perform(post("/api/v1/appointments/" + apptId + "/reschedule")
                        .header("Authorization", "Bearer " + rec)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("newSlotStart", s2.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.rescheduledFromId").value(apptId))
                .andExpect(jsonPath("$.data.status").value("BOOKED"));

        mockMvc.perform(get("/api/v1/appointments")
                        .param("date", wed.toString()).param("doctorId", quan.getId().toString()).param("status", "BOOKED")
                        .header("Authorization", "Bearer " + rec))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(1));
    }

    @Test
    void scheduleOverlapRejectedAndAbsenceReportsAffectedAppointments() throws Exception {
        String rec = token("receptionist@heartcare.vn");
        Doctor lan = doctorByEmail("doctor.lan@heartcare.vn");

        mockMvc.perform(post("/api/v1/doctors/" + lan.getId() + "/schedules")
                        .header("Authorization", "Bearer " + rec)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dayOfWeek\":1,\"startTime\":\"11:00\",\"endTime\":\"12:30\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("SCHEDULE_OVERLAP"));

        mockMvc.perform(post("/api/v1/doctors/" + lan.getId() + "/schedules")
                        .header("Authorization", "Bearer " + rec)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dayOfWeek\":7,\"startTime\":\"08:00\",\"endTime\":\"11:00\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.dayOfWeek").value(7));

        LocalDate thu = LocalDate.now(ZONE).plusWeeks(2).with(DayOfWeek.THURSDAY);
        Instant slot = ZonedDateTime.of(thu, LocalTime.of(14, 0), ZONE).toInstant();
        mockMvc.perform(post("/api/v1/appointments")
                        .header("Authorization", "Bearer " + rec)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "doctorId", lan.getId(), "slotStart", slot.toString(), "patientId", patientAn().getId()))))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/v1/doctors/" + lan.getId() + "/absences")
                        .header("Authorization", "Bearer " + rec)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"absenceDate\":\"" + thu + "\",\"startTime\":\"13:30\",\"endTime\":\"17:00\",\"reason\":\"Hội thảo\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.affectedAppointments.length()").value(1));

        mockMvc.perform(get("/api/v1/doctors/" + lan.getId() + "/available-slots").param("date", thu.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.available == true)].slotStart").isNotEmpty());
    }

    @Test
    void doctorEditsRecordAiChecksPrescriptionAndAccessIsRestricted() throws Exception {
        String pat = token("patient.an@heartcare.vn");
        String rec = token("receptionist@heartcare.vn");
        String quanToken = token("doctor.quan@heartcare.vn");
        String minhToken = token("doctor.minh@heartcare.vn");
        String admin = token("admin@heartcare.vn");
        Doctor quan = doctorByEmail("doctor.quan@heartcare.vn");
        Long patientId = patientAn().getId();

        // Bác sĩ chưa từng khám bệnh nhân -> 403
        mockMvc.perform(get("/api/v1/medical-records/patient/" + patientId)
                        .header("Authorization", "Bearer " + minhToken))
                .andExpect(status().isForbidden());

        LocalDate fri = LocalDate.now(ZONE).plusWeeks(2).with(DayOfWeek.FRIDAY);
        Instant slot = ZonedDateTime.of(fri, LocalTime.of(10, 0), ZONE).toInstant();
        long apptId = body(mockMvc.perform(post("/api/v1/appointments")
                        .header("Authorization", "Bearer " + pat)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("doctorId", quan.getId(), "slotStart", slot.toString()))))
                .andExpect(status().isCreated()).andReturn()).path("data").path("id").asLong();

        // AI kiểm tra đơn: bệnh nhân dị ứng Penicillin, kê Amoxicillin -> cảnh báo HIGH (rule engine, không cần API key)
        mockMvc.perform(post("/api/v1/ai/prescription-check")
                        .header("Authorization", "Bearer " + quanToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "patientId", patientId, "medicineNames", List.of("Amoxicillin 500mg", "Paracetamol 500mg")))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.overallRisk").value("HIGH"))
                .andExpect(jsonPath("$.data.warnings[0].type").value("ALLERGY"));

        mockMvc.perform(patch("/api/v1/appointments/" + apptId + "/check-in").header("Authorization", "Bearer " + rec))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/v1/appointments/" + apptId + "/start").header("Authorization", "Bearer " + quanToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("IN_PROGRESS"));

        long recordId = body(mockMvc.perform(post("/api/v1/medical-records")
                        .header("Authorization", "Bearer " + quanToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "appointmentId", apptId, "diagnosis", "Viêm họng cấp",
                                "prescriptionItems", List.of(Map.of("medicineName", "Paracetamol 500mg",
                                        "dosage", "1 viên", "frequency", "Khi sốt", "durationDays", 3))))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.editable").value(true))
                .andReturn()).path("data").path("id").asLong();

        // Sửa trong 24h
        mockMvc.perform(put("/api/v1/medical-records/" + recordId)
                        .header("Authorization", "Bearer " + quanToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "diagnosis", "Viêm họng cấp do virus",
                                "prescriptionItems", List.of(
                                        Map.of("medicineName", "Paracetamol 500mg", "dosage", "1 viên", "frequency", "Khi sốt", "durationDays", 3),
                                        Map.of("medicineName", "Cetirizine 10mg", "dosage", "1 viên", "frequency", "Tối", "durationDays", 5))))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.diagnosis").value("Viêm họng cấp do virus"))
                .andExpect(jsonPath("$.data.prescriptionItems.length()").value(2));

        // Bác sĩ khác không được sửa
        mockMvc.perform(put("/api/v1/medical-records/" + recordId)
                        .header("Authorization", "Bearer " + minhToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"diagnosis\":\"x\"}"))
                .andExpect(status().isForbidden());

        // Admin vô hiệu hóa mềm cần lý do, sau đó khôi phục
        mockMvc.perform(delete("/api/v1/medical-records/" + recordId).header("Authorization", "Bearer " + admin))
                .andExpect(status().isBadRequest());
        mockMvc.perform(delete("/api/v1/medical-records/" + recordId).param("reason", "Nhập nhầm bệnh nhân")
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/medical-records/" + recordId).header("Authorization", "Bearer " + pat))
                .andExpect(status().isNotFound());
        mockMvc.perform(patch("/api/v1/medical-records/" + recordId + "/restore").header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk());
    }

    @Test
    void adminStatsAuditLogsAndUserManagement() throws Exception {
        String admin = token("admin@heartcare.vn");

        mockMvc.perform(get("/api/v1/admin/stats").param("days", "14").header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.daily.length()").value(14))
                .andExpect(jsonPath("$.data.overview.activeDoctors").value(4));

        long userId = body(mockMvc.perform(post("/api/v1/users")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "letan2@heartcare.vn", "fullName", "Lễ tân Ca chiều",
                                "password", "Letan2026", "role", "RECEPTIONIST"))))
                .andExpect(status().isCreated()).andReturn()).path("data").path("id").asLong();

        mockMvc.perform(put("/api/v1/users/" + userId + "/reset-password")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"newPassword\":\"NewPass2026\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/users")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "bs.moi@heartcare.vn", "fullName", "BS Mới",
                                "password", "Doctor2026", "role", "DOCTOR"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("USE_DOCTOR_ENDPOINT"));

        mockMvc.perform(get("/api/v1/admin/audit-logs").param("action", "USER_CREATE")
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].actorEmail").value("admin@heartcare.vn"));

        String rec = token("receptionist@heartcare.vn");
        mockMvc.perform(get("/api/v1/admin/stats").header("Authorization", "Bearer " + rec))
                .andExpect(status().isForbidden());
    }
}
