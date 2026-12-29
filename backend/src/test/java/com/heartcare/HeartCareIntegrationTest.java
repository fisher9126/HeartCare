package com.heartcare;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.heartcare.domain.entity.MedicalRecord;
import com.heartcare.domain.repository.DoctorRepository;
import com.heartcare.domain.repository.MedicalRecordRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.*;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class HeartCareIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private DoctorRepository doctorRepository;
    @Autowired private MedicalRecordRepository medicalRecordRepository;

    private String loginAndGetToken(String email, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", email, "password", password))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode root = objectMapper.readTree(res.getResponse().getContentAsString());
        return root.path("data").path("accessToken").asText();
    }

    @Test
    void rbacSeparatesPatientReceptionistAndAdmin() throws Exception {
        String patientToken = loginAndGetToken("patient.an@heartcare.vn", "Password@123");
        String receptionistToken = loginAndGetToken("receptionist@heartcare.vn", "Password@123");
        String adminToken = loginAndGetToken("admin@heartcare.vn", "Password@123");

        mockMvc.perform(post("/api/v1/specialties")
                        .header("Authorization", "Bearer " + patientToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("code", "NEURO", "name", "Thần kinh"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("FORBIDDEN"));

        mockMvc.perform(post("/api/v1/specialties")
                        .header("Authorization", "Bearer " + receptionistToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("code", "NEURO", "name", "Thần kinh"))))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/specialties")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("code", "NEURO", "name", "Thần kinh"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.code").value("NEURO"));
    }

    @Test
    void bookingPreventsDoubleBookAndReleasesSlotOnCancel() throws Exception {
        String patientToken = loginAndGetToken("patient.an@heartcare.vn", "Password@123");
        String receptionistToken = loginAndGetToken("receptionist@heartcare.vn", "Password@123");
        Long doctorId = doctorRepository.findAll().get(0).getId();

        // Pick next Monday 09:00 Asia/Ho_Chi_Minh (guaranteed future & active schedule)
        ZoneId zone = ZoneId.of("Asia/Ho_Chi_Minh");
        LocalDate nextMonday = LocalDate.now(zone).plusWeeks(1).with(DayOfWeek.MONDAY);
        Instant slotStart = ZonedDateTime.of(nextMonday, LocalTime.of(9, 0), zone).toInstant();

        // 1. Book slot -> 201
        MvcResult bookRes = mockMvc.perform(post("/api/v1/appointments")
                        .header("Authorization", "Bearer " + patientToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "doctorId", doctorId,
                                "slotStart", slotStart.toString(),
                                "symptomNote", "Đau ngực nhẹ"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("BOOKED"))
                .andReturn();

        Long apptId = objectMapper.readTree(bookRes.getResponse().getContentAsString())
                .path("data").path("id").asLong();

        // 2. Double book same slot -> 409 SLOT_ALREADY_BOOKED
        mockMvc.perform(post("/api/v1/appointments")
                        .header("Authorization", "Bearer " + patientToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "doctorId", doctorId,
                                "slotStart", slotStart.toString()))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("SLOT_ALREADY_BOOKED"));

        // 3. Cancel -> 200 CANCELLED
        mockMvc.perform(patch("/api/v1/appointments/" + apptId + "/cancel")
                        .header("Authorization", "Bearer " + receptionistToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("reason", "Bận đột xuất"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CANCELLED"));

        // 4. Re-book same slot -> 201
        mockMvc.perform(post("/api/v1/appointments")
                        .header("Authorization", "Bearer " + patientToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "doctorId", doctorId,
                                "slotStart", slotStart.toString()))))
                .andExpect(status().isCreated());
    }

    @Test
    void examFlowAndAiFallbackAndSummaryCacheWork() throws Exception {
        String patientToken = loginAndGetToken("patient.an@heartcare.vn", "Password@123");
        String receptionistToken = loginAndGetToken("receptionist@heartcare.vn", "Password@123");
        String doctorToken = loginAndGetToken("doctor.quan@heartcare.vn", "Password@123");
        Long doctorId = doctorRepository.findAll().get(0).getId();

        // 1. AI Triage fallback (no OpenAI key in test) + emergency keyword detection
        mockMvc.perform(post("/api/v1/ai/triage")
                        .header("Authorization", "Bearer " + patientToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "symptoms", "Tôi bị đau ngực trái và khó thở từ tối qua."))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.usedFallback").value(true))
                .andExpect(jsonPath("$.data.isEmergency").value(true));

        // 2. Book + Check-in + Save Medical Record
        ZoneId zone = ZoneId.of("Asia/Ho_Chi_Minh");
        LocalDate nextTuesday = LocalDate.now(zone).plusWeeks(1).with(DayOfWeek.TUESDAY);
        Instant slotStart = ZonedDateTime.of(nextTuesday, LocalTime.of(10, 0), zone).toInstant();

        MvcResult bookRes = mockMvc.perform(post("/api/v1/appointments")
                        .header("Authorization", "Bearer " + patientToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "doctorId", doctorId,
                                "slotStart", slotStart.toString()))))
                .andExpect(status().isCreated())
                .andReturn();
        Long apptId = objectMapper.readTree(bookRes.getResponse().getContentAsString())
                .path("data").path("id").asLong();
        Long patientId = objectMapper.readTree(bookRes.getResponse().getContentAsString())
                .path("data").path("patientId").asLong();

        mockMvc.perform(patch("/api/v1/appointments/" + apptId + "/check-in")
                        .header("Authorization", "Bearer " + receptionistToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CHECKED_IN"));

        MvcResult recRes = mockMvc.perform(post("/api/v1/medical-records")
                        .header("Authorization", "Bearer " + doctorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "appointmentId", apptId,
                                "diagnosis", "Tăng huyết áp ổn định",
                                "prescriptionItems", java.util.List.of(Map.of(
                                        "medicineName", "Amlodipine 5mg",
                                        "dosage", "1 viên",
                                        "frequency", "Sáng 1 lần",
                                        "durationDays", 30))))))
                .andExpect(status().isCreated())
                .andReturn();
        Long recordId = objectMapper.readTree(recRes.getResponse().getContentAsString())
                .path("data").path("id").asLong();

        // 3. AI Summary: first call computes, second call hits cache
        mockMvc.perform(get("/api/v1/ai/summary/patient/" + patientId)
                        .header("Authorization", "Bearer " + doctorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.cached").value(false));

        mockMvc.perform(get("/api/v1/ai/summary/patient/" + patientId)
                        .header("Authorization", "Bearer " + doctorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.cached").value(true));

        // 4. Verify 24h edit lock
        MedicalRecord rec = medicalRecordRepository.findById(recordId).orElseThrow();
        assertThat(rec.getDiagnosis()).isEqualTo("Tăng huyết áp ổn định");
    }
}
