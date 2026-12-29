package com.heartcare.common;

import com.heartcare.domain.entity.*;
import com.heartcare.domain.repository.*;
import com.heartcare.security.Role;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalTime;
import java.util.List;

@Slf4j
@Component
@Order(10)
@ConditionalOnProperty(name = "app.seed.enabled", havingValue = "true")
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private final UserRepository userRepository;
    private final PatientRepository patientRepository;
    private final SpecialtyRepository specialtyRepository;
    private final DoctorRepository doctorRepository;
    private final DoctorScheduleRepository scheduleRepository;
    private final MedicineRepository medicineRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    @Transactional
    public void run(String... args) {
        if (specialtyRepository.count() > 0) {
            topUpMedicines();
            return;
        }

        Specialty cardio = specialtyRepository.save(Specialty.builder()
                .code("CARDIOLOGY").name("Tim mạch").description("Khám và điều trị bệnh lý tim mạch, huyết áp").build());
        Specialty general = specialtyRepository.save(Specialty.builder()
                .code("GENERAL").name("Nội tổng quát").description("Khám sức khỏe tổng quát, tiêu hóa, hô hấp").build());
        Specialty ent = specialtyRepository.save(Specialty.builder()
                .code("ENT").name("Tai Mũi Họng").description("Điều trị bệnh lý tai, mũi, họng").build());
        Specialty derma = specialtyRepository.save(Specialty.builder()
                .code("DERMATOLOGY").name("Da liễu").description("Khám và điều trị các bệnh lý về da").build());

        String defaultHash = passwordEncoder.encode("Password@123");

        userRepository.save(User.builder()
                .email("admin@heartcare.vn")
                .phone("0900000001")
                .fullName("Quản trị viên Hệ thống")
                .passwordHash(defaultHash)
                .role(Role.ADMIN)
                .build());

        userRepository.save(User.builder()
                .email("receptionist@heartcare.vn")
                .phone("0901000001")
                .fullName("Trần Thị Lễ Tân")
                .passwordHash(defaultHash)
                .role(Role.RECEPTIONIST)
                .build());

        User docUser1 = userRepository.save(User.builder()
                .email("doctor.quan@heartcare.vn")
                .phone("0902000001")
                .fullName("BS.CKII Trần Minh Quân")
                .passwordHash(defaultHash)
                .role(Role.DOCTOR)
                .build());
        Doctor doc1 = doctorRepository.save(Doctor.builder()
                .user(docUser1).specialty(cardio).degree("BSCKII").experienceYears(12)
                .bio("Chuyên điều trị tăng huyết áp, rối loạn nhịp tim và mạch vành.").slotDurationMinutes(30).build());

        User docUser2 = userRepository.save(User.builder()
                .email("doctor.lan@heartcare.vn")
                .phone("0902000002")
                .fullName("ThS.BS Nguyễn Hương Lan")
                .passwordHash(defaultHash)
                .role(Role.DOCTOR)
                .build());
        Doctor doc2 = doctorRepository.save(Doctor.builder()
                .user(docUser2).specialty(general).degree("Thạc sĩ").experienceYears(8)
                .bio("Khám nội tổng quát và quản lý bệnh mãn tính.").slotDurationMinutes(30).build());

        User docUser3 = userRepository.save(User.builder()
                .email("doctor.minh@heartcare.vn")
                .phone("0902000003")
                .fullName("BS.CKI Lê Đức Minh")
                .passwordHash(defaultHash)
                .role(Role.DOCTOR)
                .build());
        Doctor doc3 = doctorRepository.save(Doctor.builder()
                .user(docUser3).specialty(ent).degree("BSCKI").experienceYears(6)
                .bio("Nội soi tai mũi họng, điều trị viêm xoang và viêm họng mạn.").slotDurationMinutes(20).build());

        User docUser4 = userRepository.save(User.builder()
                .email("doctor.hoa@heartcare.vn")
                .phone("0902000004")
                .fullName("ThS.BS Phạm Thu Hoa")
                .passwordHash(defaultHash)
                .role(Role.DOCTOR)
                .build());
        Doctor doc4 = doctorRepository.save(Doctor.builder()
                .user(docUser4).specialty(derma).degree("Thạc sĩ").experienceYears(9)
                .bio("Điều trị mụn, viêm da cơ địa và các bệnh da dị ứng.").slotDurationMinutes(30).build());

        for (Doctor d : List.of(doc1, doc2, doc3, doc4)) {
            for (short day = 1; day <= 6; day++) {
                scheduleRepository.save(DoctorSchedule.builder()
                        .doctor(d).dayOfWeek(day).startTime(LocalTime.of(8, 0)).endTime(LocalTime.of(12, 0)).build());
                scheduleRepository.save(DoctorSchedule.builder()
                        .doctor(d).dayOfWeek(day).startTime(LocalTime.of(13, 30)).endTime(LocalTime.of(17, 0)).build());
            }
        }

        User patUser = userRepository.save(User.builder()
                .email("patient.an@heartcare.vn")
                .phone("0903000001")
                .fullName("Nguyễn Văn An")
                .passwordHash(defaultHash)
                .role(Role.PATIENT)
                .build());
        patientRepository.save(Patient.builder()
                .user(patUser).bloodType("O+").allergies("Penicillin").medicalHistory("Tăng huyết áp nhẹ").build());

        List<Medicine> meds = List.of(
                Medicine.builder().code("MED-PARA500").name("Paracetamol 500mg").unit("Viên").defaultDosage("1 viên/lần").build(),
                Medicine.builder().code("MED-AMLO5").name("Amlodipine 5mg").unit("Viên").defaultDosage("1 viên/sáng").build(),
                Medicine.builder().code("MED-LOSA50").name("Losartan 50mg").unit("Viên").defaultDosage("1 viên/tối").build(),
                Medicine.builder().code("MED-AMOX500").name("Amoxicillin 500mg").unit("Viên").defaultDosage("1 viên x 3 lần/ngày").build(),
                Medicine.builder().code("MED-OMEP20").name("Omeprazole 20mg").unit("Viên").defaultDosage("1 viên trước ăn sáng").build()
        );
        medicineRepository.saveAll(meds);
        topUpMedicines();
        log.info("HeartCare seed data initialized.");
    }

    /**
     * Bổ sung các thuốc phục vụ demo AI kiểm tra an toàn đơn thuốc (F10). Chạy idempotent theo mã thuốc
     * nên an toàn với CSDL đã có dữ liệu cũ.
     */
    private void topUpMedicines() {
        List<String[]> extra = List.of(
                new String[]{"MED-IBU400", "Ibuprofen 400mg", "Viên", "1 viên sau ăn"},
                new String[]{"MED-ASP81", "Aspirin 81mg", "Viên", "1 viên/ngày sau ăn"},
                new String[]{"MED-WARF5", "Warfarin 5mg", "Viên", "Theo INR"},
                new String[]{"MED-CLOP75", "Clopidogrel 75mg", "Viên", "1 viên/ngày"},
                new String[]{"MED-CEFU500", "Cefuroxime 500mg", "Viên", "1 viên x 2 lần/ngày"},
                new String[]{"MED-CLAR500", "Clarithromycin 500mg", "Viên", "1 viên x 2 lần/ngày"},
                new String[]{"MED-ATOR20", "Atorvastatin 20mg", "Viên", "1 viên/tối"},
                new String[]{"MED-SPIR25", "Spironolactone 25mg", "Viên", "1 viên/sáng"},
                new String[]{"MED-PRED5", "Prednisolone 5mg", "Viên", "Theo chỉ định"},
                new String[]{"MED-CETI10", "Cetirizine 10mg", "Viên", "1 viên/tối"},
                new String[]{"MED-ENAL5", "Enalapril 5mg", "Viên", "1 viên/sáng"},
                new String[]{"MED-METF500", "Metformin 500mg", "Viên", "1 viên x 2 lần/ngày sau ăn"}
        );
        for (String[] m : extra) {
            if (!medicineRepository.existsByCodeIgnoreCase(m[0])) {
                medicineRepository.save(Medicine.builder().code(m[0]).name(m[1]).unit(m[2]).defaultDosage(m[3]).build());
            }
        }
    }
}
