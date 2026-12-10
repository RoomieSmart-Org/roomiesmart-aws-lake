package com.roomiesmart.identity.domain.port.out;

import java.time.Instant;

public interface LoginNotificationPort {

    void notifyLogin(String email, String fullName, String role, Instant loginAt);
}
