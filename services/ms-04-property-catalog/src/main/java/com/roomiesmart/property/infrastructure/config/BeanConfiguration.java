package com.roomiesmart.property.infrastructure.config;

import com.roomiesmart.property.application.service.PropertyService;
import com.roomiesmart.property.domain.port.in.PropertyUseCase;
import com.roomiesmart.property.domain.port.out.PropertyRepositoryPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class BeanConfiguration {

    @Bean
    public PropertyUseCase propertyUseCase(PropertyRepositoryPort propertyRepositoryPort) {
        return new PropertyService(propertyRepositoryPort);
    }
}
