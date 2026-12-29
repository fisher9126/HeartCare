package com.heartcare;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableAsync;

@SpringBootApplication
@EnableAsync
public class HeartCareApplication {
    public static void main(String[] args) {
        SpringApplication.run(HeartCareApplication.class, args);
    }
}
