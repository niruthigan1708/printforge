package com.printforge.service;

import com.printforge.util.FileSignatures;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.List;
import java.util.Optional;

/** Stores product photos on the local filesystem, one file per product — same pattern as custom-print uploads. */
@Service
public class ProductImageService {
  private static final List<String> ALLOWED_EXTENSIONS = List.of("jpg", "jpeg", "png", "webp", "gif");
  private static final long MAX_SIZE_BYTES = 5L * 1024 * 1024;

  private final Path root;

  public ProductImageService(@Value("${app.product-image-dir:uploads/products}") String dir) {
    this.root = Path.of(dir).toAbsolutePath().normalize();
    try {
      Files.createDirectories(root);
    } catch (IOException e) {
      throw new IllegalStateException("Could not create product image directory", e);
    }
  }

  public void store(Long productId, MultipartFile file) {
    String extension = validatedExtension(file);
    delete(productId);
    copy(file, root.resolve(productId + "." + extension));
  }

  /**
   * Checks an uploaded photo (present, at most 5MB, an allowed type whose bytes match it) and
   * returns its lower-case extension.
   */
  public String validatedExtension(MultipartFile file) {
    if (file == null || file.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "An image file is required");
    if (file.getSize() > MAX_SIZE_BYTES) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Image exceeds the maximum allowed size of 5MB");
    // Only the extension is used (photos are stored under generated names). Avoid Path.of here:
    // it throws on client names that are illegal on the server's OS.
    String originalName = file.getOriginalFilename() == null ? "photo" : file.getOriginalFilename();
    String extension = extensionOf(originalName);
    if (!ALLOWED_EXTENSIONS.contains(extension)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported image type. Please upload a JPG, PNG, WEBP, or GIF file");
    if (!contentMatches(file, extension)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The file content is not a valid " + extension.toUpperCase() + " image");
    return extension;
  }

  private void copy(MultipartFile file, Path destination) {
    try {
      Files.copy(file.getInputStream(), destination, StandardCopyOption.REPLACE_EXISTING);
    } catch (IOException e) {
      throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to store the uploaded image");
    }
  }

  // ---- extra gallery photos: <productId>-<photoId>.<ext> ----------------------------------------

  /** Stores an already-validated gallery photo (see {@link #validatedExtension}). */
  public void storeExtra(Long productId, Long photoId, String extension, MultipartFile file) {
    copy(file, root.resolve(productId + "-" + photoId + "." + extension));
  }

  public Optional<Resource> findExtra(Long productId, Long photoId, String extension) {
    Path path = root.resolve(productId + "-" + photoId + "." + extension);
    return Files.isRegularFile(path) ? Optional.of(new FileSystemResource(path)) : Optional.empty();
  }

  public void deleteExtra(Long productId, Long photoId, String extension) {
    try { Files.deleteIfExists(root.resolve(productId + "-" + photoId + "." + extension)); } catch (IOException ignored) { }
  }

  /** Removes every gallery photo file of a product (when the product itself is deleted). */
  public void deleteExtras(Long productId) {
    try (var stream = Files.list(root)) {
      stream.filter(path -> path.getFileName().toString().startsWith(productId + "-")).forEach(path -> {
        try { Files.deleteIfExists(path); } catch (IOException ignored) { }
      });
    } catch (IOException ignored) { }
  }

  /**
   * Stores a photo the application itself ships (demo seed data), replacing any existing one.
   * Uploads from users go through {@link #store(Long, MultipartFile)}, which validates them.
   */
  public void storeBundled(Long productId, InputStream content, String extension) throws IOException {
    delete(productId);
    Files.copy(content, root.resolve(productId + "." + extension), StandardCopyOption.REPLACE_EXISTING);
  }

  public Optional<Resource> find(Long productId) {
    try (var stream = Files.list(root)) {
      return stream.filter(path -> path.getFileName().toString().startsWith(productId + ".")).findFirst().map(FileSystemResource::new);
    } catch (IOException e) {
      return Optional.empty();
    }
  }

  public void delete(Long productId) {
    try (var stream = Files.list(root)) {
      stream.filter(path -> path.getFileName().toString().startsWith(productId + ".")).forEach(path -> {
        try { Files.deleteIfExists(path); } catch (IOException ignored) { }
      });
    } catch (IOException ignored) { }
  }

  public MediaType mediaTypeFor(Resource resource) {
    String name = resource.getFilename() == null ? "" : resource.getFilename().toLowerCase();
    if (name.endsWith(".png")) return MediaType.IMAGE_PNG;
    if (name.endsWith(".webp")) return MediaType.valueOf("image/webp");
    if (name.endsWith(".gif")) return MediaType.IMAGE_GIF;
    return MediaType.IMAGE_JPEG;
  }

  /** Photos are served with a type taken from the extension, so the bytes must really be that type. */
  private static boolean contentMatches(MultipartFile file, String extension) {
    try {
      return FileSignatures.looksLikeImage(extension, file::getInputStream);
    } catch (IOException e) {
      return false;
    }
  }

  private String extensionOf(String fileName) {
    int dot = fileName.lastIndexOf('.');
    if (dot < 0 || dot == fileName.length() - 1) return "";
    return fileName.substring(dot + 1).toLowerCase();
  }
}
