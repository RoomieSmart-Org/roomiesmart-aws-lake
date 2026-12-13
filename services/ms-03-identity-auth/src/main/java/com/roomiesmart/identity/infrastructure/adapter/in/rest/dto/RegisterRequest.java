package com.roomiesmart.identity.infrastructure.adapter.in.rest.dto;

import com.roomiesmart.identity.domain.model.PasswordPolicy;
import com.roomiesmart.identity.domain.model.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record RegisterRequest(
        @NotBlank(message = "El correo es obligatorio")
        @Email(message = "Formato de correo invalido")
        String email,

        @NotBlank(message = "La contraseña es obligatoria")
        @Size(min = PasswordPolicy.MIN_LENGTH, max = PasswordPolicy.MAX_LENGTH,
                message = "La contraseña debe tener entre 8 y 64 caracteres")
        @Pattern(
                regexp = PasswordPolicy.PASSWORD_REGEX,
                message = "La contraseña debe incluir 1 mayúscula, 1 minúscula, 1 número y 1 símbolo permitido (@$!%*?&.#_-), sin espacios ni caracteres no permitidos"
        )
        String password,

        @NotBlank(message = "El nombre completo es obligatorio")
        String fullName,

        Role role
) {}
