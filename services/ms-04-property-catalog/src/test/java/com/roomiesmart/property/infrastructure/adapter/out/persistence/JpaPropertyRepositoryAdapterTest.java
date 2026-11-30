package com.roomiesmart.property.infrastructure.adapter.out.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.roomiesmart.property.domain.model.Property;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class JpaPropertyRepositoryAdapterTest {

    @Mock
    private SpringDataPropertyRepository springDataRepository;

    private JpaPropertyRepositoryAdapter adapter;

    @BeforeEach
    void setUp() {
        adapter = new JpaPropertyRepositoryAdapter(springDataRepository);
    }

    @Test
    void saveShouldMapEntityAndReturnDomainProperty() {
        UUID id = UUID.randomUUID();
        Instant now = Instant.now();
        Property property = new Property(
                id, "Estudio", "Desc", new BigDecimal("950.00"),
                "Cali", "Av 6 #10-20", 1, "owner-1", true, now);

        when(springDataRepository.save(any(PropertyJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        Property saved = adapter.save(property);

        assertEquals(id, saved.id());
        assertEquals("Cali", saved.city());
        assertEquals("owner-1", saved.ownerId());
        verify(springDataRepository).save(any(PropertyJpaEntity.class));
    }

    @Test
    void findAllFilteredShouldQueryByCityAndMaxPriceWhenBothProvided() {
        PropertyJpaEntity entity = sampleEntity();
        when(springDataRepository.findByCityContainingIgnoreCaseAndPriceLessThanEqualOrderByCreatedAtDesc(
                "Bogota", new BigDecimal("2000"))).thenReturn(List.of(entity));

        List<Property> result = adapter.findAllFiltered("Bogota", new BigDecimal("2000"));

        assertEquals(1, result.size());
        verify(springDataRepository)
                .findByCityContainingIgnoreCaseAndPriceLessThanEqualOrderByCreatedAtDesc("Bogota", new BigDecimal("2000"));
    }

    @Test
    void findAllFilteredShouldQueryByCityOnly() {
        when(springDataRepository.findByCityContainingIgnoreCaseOrderByCreatedAtDesc("Medellin"))
                .thenReturn(List.of(sampleEntity()));

        List<Property> result = adapter.findAllFiltered("Medellin", null);

        assertEquals(1, result.size());
        verify(springDataRepository).findByCityContainingIgnoreCaseOrderByCreatedAtDesc("Medellin");
    }

    @Test
    void findAllFilteredShouldQueryByMaxPriceOnly() {
        when(springDataRepository.findByPriceLessThanEqualOrderByCreatedAtDesc(new BigDecimal("1500")))
                .thenReturn(List.of(sampleEntity()));

        List<Property> result = adapter.findAllFiltered(null, new BigDecimal("1500"));

        assertEquals(1, result.size());
        verify(springDataRepository).findByPriceLessThanEqualOrderByCreatedAtDesc(new BigDecimal("1500"));
    }

    @Test
    void findAllFilteredShouldQueryAllWhenNoFilters() {
        when(springDataRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(sampleEntity()));

        List<Property> result = adapter.findAllFiltered(null, null);

        assertEquals(1, result.size());
        verify(springDataRepository).findAllByOrderByCreatedAtDesc();
    }

    @Test
    void findByIdAndDeleteByIdShouldDelegateToSpringDataRepository() {
        PropertyJpaEntity entity = sampleEntity();
        when(springDataRepository.findById(entity.getId())).thenReturn(Optional.of(entity));

        Optional<Property> found = adapter.findById(entity.getId());
        adapter.deleteById(entity.getId());

        assertTrue(found.isPresent());
        assertEquals(entity.getId(), found.get().id());
        verify(springDataRepository).deleteById(entity.getId());
    }

    private PropertyJpaEntity sampleEntity() {
        return new PropertyJpaEntity(
                UUID.randomUUID(),
                "Habitacion Norte",
                "Incluye servicios",
                new BigDecimal("1100.00"),
                "Bogota",
                "Cra 15 #100-20",
                1,
                "owner-7",
                true,
                Instant.now()
        );
    }
}
