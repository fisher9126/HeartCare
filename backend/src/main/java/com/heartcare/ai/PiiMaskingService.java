package com.heartcare.ai;

import org.springframework.stereotype.Service;

import java.util.regex.Pattern;

@Service
public class PiiMaskingService {

    private static final Pattern EMAIL_PATTERN =
            Pattern.compile("[a-zA-Z0-9._%+\\-]+@[a-zA-Z0-9.\\-]+\\.[a-zA-Z]{2,}");
    private static final Pattern VN_PHONE_PATTERN =
            Pattern.compile("(?:\\+84|0)(?:3|5|7|8|9)[0-9\\s.\\-]{7,10}[0-9]");
    private static final Pattern CCCD_PATTERN =
            Pattern.compile("\\b\\d{9}(?:\\d{3})?\\b");
    private static final Pattern ADDRESS_PATTERN =
            Pattern.compile("(?i)(?:địa chỉ|số nhà|đường|phường|xã|quận|huyện|thành phố|tỉnh)\\s+[^,.;\\n]{2,60}");

    public String mask(String input, String knownFullName) {
        if (input == null || input.isBlank()) {
            return "";
        }
        String masked = input;
        if (knownFullName != null && !knownFullName.isBlank()) {
            masked = masked.replaceAll("(?i)" + Pattern.quote(knownFullName.trim()), "[PATIENT]");
        }
        masked = EMAIL_PATTERN.matcher(masked).replaceAll("[EMAIL]");
        masked = VN_PHONE_PATTERN.matcher(masked).replaceAll("[PHONE]");
        masked = CCCD_PATTERN.matcher(masked).replaceAll("[ID_NUMBER]");
        masked = ADDRESS_PATTERN.matcher(masked).replaceAll("[ADDRESS]");
        return masked;
    }
}
