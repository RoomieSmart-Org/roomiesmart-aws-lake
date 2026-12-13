package com.roomiesmart.property.domain.port.out;

import com.roomiesmart.property.domain.model.AuthenticatedUser;

public interface TokenValidatorPort {

    AuthenticatedUser parseAndValidate(String token);
}
