package com.printforge.repository;

import com.printforge.entity.ProductPhoto;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ProductPhotoRepository extends JpaRepository<ProductPhoto, Long> {
  List<ProductPhoto> findByProduct_IdOrderBySortOrderAscIdAsc(Long productId);

  Optional<ProductPhoto> findByIdAndProduct_Id(Long id, Long productId);

  long countByProduct_Id(Long productId);
}
