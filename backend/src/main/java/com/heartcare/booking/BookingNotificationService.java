package com.heartcare.booking;

import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.time.Instant;

@Slf4j
@Service
public class BookingNotificationService {

    @Async
    public void sendBookingConfirmation(String email, String bookingCode, String doctorName, Instant slotStart) {
        // Async non-blocking notification (BR-03); ready for JavaMailSender SMTP integration
        log.info("[NOTIFICATION] Confirmation sent to {} | bookingCode={} | doctor={} | slotStart={}",
                email, bookingCode, doctorName, slotStart);
    }
}
