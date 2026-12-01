package com.printforge.repository;

import com.printforge.entity.DiscountCode;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;

public interface DiscountCodeRepository extends JpaRepository<DiscountCode, Long> {
  Optional<DiscountCode> findByCode(String code);

  boolean existsByCode(String code);

  /** Locks the code's row, so two orders cannot both take its last use. */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select d from DiscountCode d where d.code = :code")
  Optional<DiscountCode> findByCodeForUpdate(@Param("code") String code);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select d from DiscountCode d where d.id = :id")
  Optional<DiscountCode> findByIdForUpdate(@Param("id") Long id);

}
