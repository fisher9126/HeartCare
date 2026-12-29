package com.heartcare.domain.repository;

import com.heartcare.domain.entity.Medicine;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface MedicineRepository extends JpaRepository<Medicine, Long> {
    boolean existsByCodeIgnoreCase(String code);

    @Query("""
            SELECT m FROM Medicine m
            WHERE m.active = true
              AND (:keyword IS NULL OR :keyword = ''
                   OR LOWER(m.name) LIKE LOWER(CONCAT('%', :keyword, '%'))
                   OR LOWER(m.code) LIKE LOWER(CONCAT('%', :keyword, '%')))
            ORDER BY m.name ASC
            """)
    List<Medicine> searchActive(@Param("keyword") String keyword);

    List<Medicine> findAllByOrderByActiveDescNameAsc();
}
