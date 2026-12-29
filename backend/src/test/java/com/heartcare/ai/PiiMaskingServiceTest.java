package com.heartcare.ai;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class PiiMaskingServiceTest {

    private final PiiMaskingService service = new PiiMaskingService();

    @Test
    void masksAllSensitivePiiFields() {
        String raw = "Tôi là Nguyễn Văn An, SĐT 0912345678, CCCD 001200012345, email an@gmail.com, địa chỉ 123 Lê Lợi, bị đau ngực.";
        String masked = service.mask(raw, "Nguyễn Văn An");

        assertThat(masked).doesNotContain("Nguyễn Văn An", "0912345678", "001200012345", "an@gmail.com", "123 Lê Lợi");
        assertThat(masked).contains("[PATIENT]", "[PHONE]", "[ID_NUMBER]", "[EMAIL]", "[ADDRESS]", "đau ngực");
    }
}
