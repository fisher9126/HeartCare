package com.heartcare.ai;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class PrescriptionSafetyServiceTest {

    private final PrescriptionSafetyService service =
            new PrescriptionSafetyService(null, null, null, null, null, null);

    @Test
    void detectsDirectAllergyAsHigh() {
        var warnings = service.ruleBasedCheck(List.of("Amoxicillin 500mg"), List.of(), List.of("Penicillin"));
        assertThat(warnings).anySatisfy(w -> {
            assertThat(w.type()).isEqualTo("ALLERGY");
            assertThat(w.severity()).isEqualTo("HIGH");
        });
    }

    @Test
    void detectsCrossAllergyAsMedium() {
        var warnings = service.ruleBasedCheck(List.of("Cefuroxime 500mg"), List.of(), List.of("Penicillin"));
        assertThat(warnings).anySatisfy(w -> {
            assertThat(w.type()).isEqualTo("ALLERGY");
            assertThat(w.severity()).isEqualTo("MEDIUM");
        });
    }

    @Test
    void detectsInteractionIncludingActiveMedication() {
        var warnings = service.ruleBasedCheck(List.of("Ibuprofen 400mg"), List.of("Warfarin 5mg"), List.of());
        assertThat(warnings).anySatisfy(w -> {
            assertThat(w.type()).isEqualTo("INTERACTION");
            assertThat(w.severity()).isEqualTo("HIGH");
        });
    }

    @Test
    void detectsDuplicateClass() {
        var warnings = service.ruleBasedCheck(List.of("Ibuprofen 400mg", "Diclofenac 50mg"), List.of(), List.of());
        assertThat(warnings).anyMatch(w -> w.type().equals("DUPLICATE"));
    }

    @Test
    void safePrescriptionHasNoWarnings() {
        var warnings = service.ruleBasedCheck(List.of("Paracetamol 500mg", "Cetirizine 10mg"), List.of(), List.of("Không"));
        assertThat(warnings).isEmpty();
    }
}
